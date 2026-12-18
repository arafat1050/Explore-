import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request } from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { db, initSchema, seedDatabaseIfEmpty, getAuthorizedAdminEmails } from './server/db.ts';
import {
  ADMIN_SESSION_COOKIE,
  BASE_COOKIE_OPTIONS,
  CUSTOMER_SESSION_COOKIE,
  OAUTH_NONCE_COOKIE_OPTIONS,
  OAUTH_STATE_COOKIE,
  consumeOAuthState,
  createOAuthState,
  getAdminFromRequest,
  getAppUrl,
  getCustomerFromRequest,
  getRedirectUri,
  hashPassword,
  isAllowedProductImageUrl,
  isFirebaseAuthConfigured,
  isGoogleOAuthConfigured,
  isSafeUrl,
  logAdminAction,
  rateLimit,
  renderOAuthCallbackHtml,
  requireAdmin,
  requireCustomer,
  requireSameOrigin,
  sanitizeText,
  signSessionToken,
  verifyFirebaseIdToken,
  verifyPassword,
  type AuthenticatedAdmin,
  type AuthenticatedCustomer,
} from './server/auth.ts';

initSchema();
seedDatabaseIfEmpty();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());

// Secure static serving for uploaded media
const UPLOADS_DIR = path.resolve('uploads');
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
    const allowedExts = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico', '.gif'];
    const safeExt = allowedExts.includes(ext) ? ext : '.png';
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedMimes = [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/svg+xml',
      'image/x-icon',
      'image/vnd.microsoft.icon',
      'image/gif',
    ];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Only PNG, JPG, WEBP, SVG, GIF, or ICO images are allowed.'));
    }
  },
});

// Helper functions to hydrate DB records
function getAllSettings() {
  const rows = db.prepare('SELECT key, value_json FROM site_settings').all() as Array<{
    key: string;
    value_json: string;
  }>;
  const bundle: Record<string, unknown> = {};
  for (const row of rows) {
    try {
      bundle[row.key] = JSON.parse(row.value_json);
    } catch {
      bundle[row.key] = {};
    }
  }
  return bundle;
}

function hydrateProducts(rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) return [];
  const imgStmt = db.prepare(
    'SELECT id, product_id, image_url, alt_text, is_primary, sort_order FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC',
  );
  return rows.map((r) => ({
    ...r,
    variations: safeJsonParse(r.variations_json as string, []),
    specs: safeJsonParse(r.specs_json as string, []),
    images: imgStmt.all(r.id),
  }));
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 72) || `item-${Date.now()}`
  );
}

// ============================================================================
// SEO ENDPOINTS (robots.txt & dynamic sitemap.xml)
// ============================================================================
app.get('/robots.txt', (_req, res) => {
  const settings = getAllSettings();
  const seo = (settings.seo || {}) as { robotsTxt?: string };
  const baseUrl = getAppUrl();
  const content = seo.robotsTxt || `User-agent: *\nAllow: /\nDisallow: /api/admin/\nSitemap: ${baseUrl}/sitemap.xml`;
  res.type('text/plain').send(content);
});

app.get('/sitemap.xml', (_req, res) => {
  const baseUrl = getAppUrl();
  const categories = db
    .prepare('SELECT slug, created_at FROM categories WHERE is_enabled = 1')
    .all() as Array<{ slug: string; created_at: string }>;
  const products = db
    .prepare('SELECT slug, created_at FROM products WHERE is_enabled = 1')
    .all() as Array<{ slug: string; created_at: string }>;

  const urls = [
    `<url><loc>${baseUrl}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    `<url><loc>${baseUrl}/search</loc><changefreq>daily</changefreq><priority>0.8</priority></url>`,
    `<url><loc>${baseUrl}/track</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>`,
    ...categories.map(
      (c) => `<url><loc>${baseUrl}/category/${encodeURIComponent(c.slug)}</loc><changefreq>weekly</changefreq><priority>0.85</priority></url>`,
    ),
    ...products.map(
      (p) => `<url><loc>${baseUrl}/product/${encodeURIComponent(p.slug)}</loc><changefreq>weekly</changefreq><priority>0.75</priority></url>`,
    ),
  ];

  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`,
  );
});

// ============================================================================
// GOOGLE OAUTH 2.0 (Customer + Admin)
// ============================================================================
app.get('/api/auth/google/url', rateLimit(30, 60_000), (req, res) => {
  const mode = req.query['mode'] === 'admin' ? 'admin' : 'customer';
  const clientId = process.env['GOOGLE_CLIENT_ID']?.trim();
  if (!clientId) {
    res.status(503).json({
      error: 'Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets.',
      redirectUri: getRedirectUri(),
    });
    return;
  }

  const { state, nonce } = createOAuthState(mode);
  res.cookie(OAUTH_STATE_COOKIE, nonce, {
    ...OAUTH_NONCE_COOKIE_OPTIONS,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
    state,
  });

  res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
});

app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[OAUTH_STATE_COOKIE] as string | undefined;

  res.clearCookie(OAUTH_STATE_COOKIE, OAUTH_NONCE_COOKIE_OPTIONS);

  const check = consumeOAuthState(state, stateNonce);
  const mode = check.mode || 'customer';

  if (error || !code || !check.valid) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, mode, error || 'Invalid or expired OAuth verification state.'));
    return;
  }

  try {
    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env['GOOGLE_CLIENT_ID'] || '',
        client_secret: process.env['GOOGLE_CLIENT_SECRET'] || '',
        code,
        redirect_uri: getRedirectUri(),
      }),
    });

    const tokenData = (await tokenResp.json()) as { access_token?: string; error_description?: string; error?: string };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
    }

    const userResp = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = (await userResp.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!userResp.ok || !profile.email || !profile.email_verified) {
      throw new Error('Verified Google email address is required.');
    }

    const emailLower = profile.email.toLowerCase();

    if (mode === 'admin') {
      const authorized = getAuthorizedAdminEmails();
      if (!authorized.includes(emailLower)) {
        res
          .status(403)
          .type('html')
          .send(
            renderOAuthCallbackHtml(
              false,
              'admin',
              'Access denied. This Google account is not authorized for administrator access.',
            ),
          );
        return;
      }

      let adminRow = db
        .prepare('SELECT id, email FROM administrators WHERE email = ?')
        .get(emailLower) as { id: number; email: string } | undefined;

      if (!adminRow) {
        const created = db
          .prepare('INSERT INTO administrators (email, name, avatar_url, role) VALUES (?, ?, ?, ?)')
          .run(emailLower, profile.name || 'Administrator', profile.picture || '', 'super_admin');
        adminRow = { id: Number(created.lastInsertRowid), email: emailLower };
      } else {
        db.prepare(
          "UPDATE administrators SET name = COALESCE(NULLIF(?, ''), name), avatar_url = COALESCE(NULLIF(?, ''), avatar_url), last_login_at = datetime('now') WHERE id = ?",
        ).run(profile.name || '', profile.picture || '', adminRow.id);
      }

      const token = signSessionToken({ sub: adminRow.id, email: emailLower, role: 'admin' });
      res.cookie(ADMIN_SESSION_COOKIE, token, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      logAdminAction(emailLower, 'admin_google_login', 'administrator', adminRow.id, 'Authenticated via Google OAuth');
      res.type('html').send(renderOAuthCallbackHtml(true, 'admin'));
      return;
    }

    // Customer sign-in/upsert
    let customer = db
      .prepare('SELECT id, email FROM customers WHERE email = ?')
      .get(emailLower) as { id: number; email: string } | undefined;

    if (!customer) {
      const referral = `EXP${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const inserted = db
        .prepare(
          'INSERT INTO customers (email, name, avatar_url, google_sub, referral_code) VALUES (?, ?, ?, ?, ?)',
        )
        .run(emailLower, profile.name || emailLower.split('@')[0], profile.picture || '', profile.sub || '', referral);
      customer = { id: Number(inserted.lastInsertRowid), email: emailLower };
    } else {
      db.prepare(
        "UPDATE customers SET name = COALESCE(NULLIF(?, ''), name), avatar_url = COALESCE(NULLIF(?, ''), avatar_url), google_sub = COALESCE(NULLIF(?, ''), google_sub) WHERE id = ?",
      ).run(profile.name || '', profile.picture || '', profile.sub || '', customer.id);
    }

    const token = signSessionToken({ sub: customer.id, email: emailLower, role: 'customer' });
    res.cookie(CUSTOMER_SESSION_COOKIE, token, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true, 'customer'));
  } catch (err) {
    console.error('OAuth callback failure:', err);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, mode, 'Google authentication could not be completed.'));
  }
});

// ============================================================================
// CUSTOMER AUTHENTICATION & ACCOUNT ROUTES
// ============================================================================
app.get('/api/auth/me', (req, res) => {
  const customer = getCustomerFromRequest(req);
  res.json({
    customer,
    googleConfigured: isFirebaseAuthConfigured() || isGoogleOAuthConfigured(),
  });
});

app.post('/api/auth/firebase', rateLimit(30, 60_000), requireSameOrigin, async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const bodyToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const idToken = bearerToken || bodyToken;

    if (!idToken) {
      res.status(401).json({ error: 'Firebase ID token is required.' });
      return;
    }

    const decoded = await verifyFirebaseIdToken(idToken);
    if (!decoded.email || !decoded.email_verified) {
      res.status(403).json({ error: 'A verified Google email address is required.' });
      return;
    }

    const emailLower = decoded.email.toLowerCase();
    const displayName = sanitizeText(decoded.name || emailLower.split('@')[0], 120);
    const avatarUrl = isSafeUrl(decoded.picture || '') ? sanitizeText(decoded.picture || '', 500) : '';

    let customer = db
      .prepare('SELECT id, email FROM customers WHERE email = ?')
      .get(emailLower) as { id: number; email: string } | undefined;

    if (!customer) {
      const referral = `EXP${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const inserted = db
        .prepare(
          'INSERT INTO customers (email, name, avatar_url, google_sub, referral_code) VALUES (?, ?, ?, ?, ?)',
        )
        .run(emailLower, displayName, avatarUrl, decoded.uid, referral);
      customer = { id: Number(inserted.lastInsertRowid), email: emailLower };
    } else {
      db.prepare(
        "UPDATE customers SET name = COALESCE(NULLIF(?, ''), name), avatar_url = COALESCE(NULLIF(?, ''), avatar_url), google_sub = COALESCE(NULLIF(?, ''), google_sub) WHERE id = ?",
      ).run(displayName, avatarUrl, decoded.uid, customer.id);
    }

    const token = signSessionToken({ sub: customer.id, email: emailLower, role: 'customer' });
    res.cookie(CUSTOMER_SESSION_COOKIE, token, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    const fullCustomer = db
      .prepare(
        'SELECT id, email, name, phone, address, avatar_url, loyalty_points, referral_code, created_at FROM customers WHERE id = ?',
      )
      .get(customer.id);
    res.json({ customer: fullCustomer, firebaseUid: decoded.uid });
  } catch (err) {
    console.error('Firebase customer token verification error:', err);
    res.status(401).json({ error: 'Invalid or expired Google sign-in token.' });
  }
});

app.post('/api/auth/register', rateLimit(15, 60_000), requireSameOrigin, (req, res) => {
  const name = sanitizeText(req.body?.name, 120);
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const phone = sanitizeText(req.body?.phone, 40);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || !email || !email.includes('@') || password.length < 6) {
    res.status(400).json({ error: 'Valid name, email, and a password of at least 6 characters are required.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM customers WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const referralCode = `EXP${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const result = db
    .prepare(
      'INSERT INTO customers (email, name, phone, password_hash, referral_code) VALUES (?, ?, ?, ?, ?)',
    )
    .run(email, name, phone, passwordHash, referralCode);

  const id = Number(result.lastInsertRowid);
  const token = signSessionToken({ sub: id, email, role: 'customer' });
  res.cookie(CUSTOMER_SESSION_COOKIE, token, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  const customer = db
    .prepare(
      'SELECT id, email, name, phone, address, avatar_url, loyalty_points, referral_code, created_at FROM customers WHERE id = ?',
    )
    .get(id);
  res.status(201).json({ customer });
});

app.post('/api/auth/login', rateLimit(20, 60_000), requireSameOrigin, (req, res) => {
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const row = db
    .prepare('SELECT id, email, name, phone, address, avatar_url, password_hash, loyalty_points, referral_code, created_at FROM customers WHERE email = ?')
    .get(email) as (AuthenticatedCustomer & { password_hash: string }) | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken({ sub: row.id, email: row.email, role: 'customer' });
  res.cookie(CUSTOMER_SESSION_COOKIE, token, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  const { password_hash: _ph, ...safeCustomer } = row;
  res.json({ customer: safeCustomer });
});

app.post('/api/auth/logout', requireSameOrigin, (_req, res) => {
  res.clearCookie(CUSTOMER_SESSION_COOKIE, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

app.put('/api/auth/profile', requireSameOrigin, requireCustomer, (req, res) => {
  const customer = (req as Request & { customer: AuthenticatedCustomer }).customer;
  const name = sanitizeText(req.body?.name, 120) || customer.name;
  const phone = sanitizeText(req.body?.phone, 40);
  const address = sanitizeText(req.body?.address, 400);

  db.prepare('UPDATE customers SET name = ?, phone = ?, address = ? WHERE id = ?').run(
    name,
    phone,
    address,
    customer.id,
  );
  const updated = db
    .prepare(
      'SELECT id, email, name, phone, address, avatar_url, loyalty_points, referral_code, created_at FROM customers WHERE id = ?',
    )
    .get(customer.id);
  res.json({ customer: updated });
});

app.get('/api/customer/orders', requireCustomer, (req, res) => {
  const customer = (req as Request & { customer: AuthenticatedCustomer }).customer;
  const orders = db
    .prepare('SELECT * FROM orders WHERE customer_id = ? OR LOWER(customer_email) = LOWER(?) ORDER BY id DESC')
    .all(customer.id, customer.email) as Array<Record<string, unknown>>;

  const itemStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const hydrated = orders.map((o) => ({
    ...o,
    form_submission: safeJsonParse(o.form_submission_json as string, {}),
    tracking_history: safeJsonParse(o.tracking_history_json as string, []),
    items: itemStmt.all(o.id),
  }));
  res.json({ orders: hydrated });
});

// ============================================================================
// ADMIN AUTHENTICATION ROUTES
// ============================================================================
app.get('/api/admin-auth/status', (req, res) => {
  const admin = getAdminFromRequest(req);
  const googleConfigured = isFirebaseAuthConfigured() || isGoogleOAuthConfigured();
  const primaryAdmin = db
    .prepare('SELECT id, password_hash FROM administrators ORDER BY id ASC LIMIT 1')
    .get() as { id: number; password_hash: string } | undefined;

  res.json({
    authenticated: Boolean(admin),
    admin: admin || null,
    googleConfigured,
    hasFallbackPasskey: Boolean(primaryAdmin?.password_hash),
    callbackUrl: getRedirectUri(),
  });
});

app.post('/api/admin-auth/firebase', rateLimit(20, 60_000), requireSameOrigin, async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const bodyToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const idToken = bearerToken || bodyToken;

    if (!idToken) {
      res.status(403).json({ error: 'Firebase ID token is required for administrator sign-in.' });
      return;
    }

    const decoded = await verifyFirebaseIdToken(idToken);
    if (!decoded.email || !decoded.email_verified) {
      res.status(403).json({ error: 'A verified Google email address is required.' });
      return;
    }

    const emailLower = decoded.email.toLowerCase();
    const authorized = getAuthorizedAdminEmails();
    if (!authorized.includes(emailLower)) {
      res.status(403).json({
        error: 'Access denied. This Google account is not authorized for administrator access.',
      });
      return;
    }

    const displayName = sanitizeText(decoded.name || 'Administrator', 120);
    const avatarUrl = isSafeUrl(decoded.picture || '') ? sanitizeText(decoded.picture || '', 500) : '';

    let adminRow = db
      .prepare('SELECT id, email, name, avatar_url, role, permissions_json FROM administrators WHERE email = ?')
      .get(emailLower) as
      | { id: number; email: string; name: string; avatar_url: string; role: string; permissions_json: string }
      | undefined;

    if (!adminRow) {
      const created = db
        .prepare('INSERT INTO administrators (email, name, avatar_url, role) VALUES (?, ?, ?, ?)')
        .run(emailLower, displayName, avatarUrl, 'super_admin');
      adminRow = db
        .prepare('SELECT id, email, name, avatar_url, role, permissions_json FROM administrators WHERE id = ?')
        .get(Number(created.lastInsertRowid)) as {
        id: number;
        email: string;
        name: string;
        avatar_url: string;
        role: string;
        permissions_json: string;
      };
    } else {
      db.prepare(
        "UPDATE administrators SET name = COALESCE(NULLIF(?, ''), name), avatar_url = COALESCE(NULLIF(?, ''), avatar_url), last_login_at = datetime('now') WHERE id = ?",
      ).run(displayName, avatarUrl, adminRow.id);
    }

    const token = signSessionToken({ sub: adminRow.id, email: emailLower, role: 'admin' });
    res.cookie(ADMIN_SESSION_COOKIE, token, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    logAdminAction(emailLower, 'admin_firebase_login', 'administrator', adminRow.id, 'Authenticated via Firebase Google Auth');

    res.json({
      admin: {
        id: adminRow.id,
        email: adminRow.email,
        name: adminRow.name,
        avatar_url: adminRow.avatar_url,
        role: adminRow.role,
        permissions: safeJsonParse(adminRow.permissions_json, ['all']),
      },
      firebaseUid: decoded.uid,
    });
  } catch (err) {
    console.error('Firebase admin token verification error:', err);
    res.status(403).json({ error: 'Administrator Google authentication could not be verified.' });
  }
});

// Preview-only atomic first-run admin claim when Google OAuth secrets aren't configured yet
app.post('/api/admin-auth/claim-preview', rateLimit(10, 60_000), requireSameOrigin, (req, res) => {
  if (isFirebaseAuthConfigured() || isGoogleOAuthConfigured()) {
    res.status(403).json({ error: 'Google Sign-In is active. Sign in with your authorized Google account.' });
    return;
  }
  const passkey = typeof req.body?.passkey === 'string' ? req.body.passkey.trim() : '';
  if (passkey.length < 8) {
    res.status(400).json({ error: 'Passkey must be at least 8 characters.' });
    return;
  }
  const primaryAdmin = db
    .prepare('SELECT id, email, name, avatar_url, role, permissions_json, password_hash FROM administrators ORDER BY id ASC LIMIT 1')
    .get() as
    | { id: number; email: string; name: string; avatar_url: string; role: string; permissions_json: string; password_hash: string }
    | undefined;

  if (!primaryAdmin) {
    res.status(500).json({ error: 'No administrator record initialized.' });
    return;
  }
  if (primaryAdmin.password_hash) {
    res.status(409).json({ error: 'Preview admin passkey is already claimed. Use it to sign in.' });
    return;
  }

  const hash = hashPassword(passkey);
  const updated = db
    .prepare("UPDATE administrators SET password_hash = ?, last_login_at = datetime('now') WHERE id = ? AND password_hash = ''")
    .run(hash, primaryAdmin.id);

  if (updated.changes === 0) {
    res.status(409).json({ error: 'Preview admin passkey is already claimed.' });
    return;
  }

  const token = signSessionToken({ sub: primaryAdmin.id, email: primaryAdmin.email, role: 'admin' });
  res.cookie(ADMIN_SESSION_COOKIE, token, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  logAdminAction(primaryAdmin.email, 'admin_preview_claim', 'administrator', primaryAdmin.id, 'Claimed preview admin passkey');
  res.json({
    admin: {
      id: primaryAdmin.id,
      email: primaryAdmin.email,
      name: primaryAdmin.name,
      avatar_url: primaryAdmin.avatar_url,
      role: primaryAdmin.role,
      permissions: safeJsonParse(primaryAdmin.permissions_json, ['all']),
    },
  });
});

app.post('/api/admin-auth/verify-preview', rateLimit(10, 60_000), requireSameOrigin, (req, res) => {
  if (isFirebaseAuthConfigured() || isGoogleOAuthConfigured()) {
    res.status(403).json({ error: 'Google Sign-In is active. Sign in with your authorized Google account.' });
    return;
  }
  const passkey = typeof req.body?.passkey === 'string' ? req.body.passkey.trim() : '';
  const primaryAdmin = db
    .prepare('SELECT id, email, name, avatar_url, role, permissions_json, password_hash FROM administrators ORDER BY id ASC LIMIT 1')
    .get() as
    | { id: number; email: string; name: string; avatar_url: string; role: string; permissions_json: string; password_hash: string }
    | undefined;

  if (!primaryAdmin || !primaryAdmin.password_hash || !verifyPassword(passkey, primaryAdmin.password_hash)) {
    res.status(401).json({ error: 'Invalid administrator passkey.' });
    return;
  }

  db.prepare("UPDATE administrators SET last_login_at = datetime('now') WHERE id = ?").run(primaryAdmin.id);
  const token = signSessionToken({ sub: primaryAdmin.id, email: primaryAdmin.email, role: 'admin' });
  res.cookie(ADMIN_SESSION_COOKIE, token, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  res.json({
    admin: {
      id: primaryAdmin.id,
      email: primaryAdmin.email,
      name: primaryAdmin.name,
      avatar_url: primaryAdmin.avatar_url,
      role: primaryAdmin.role,
      permissions: safeJsonParse(primaryAdmin.permissions_json, ['all']),
    },
  });
});

app.post('/api/admin-auth/logout', requireSameOrigin, (_req, res) => {
  res.clearCookie(ADMIN_SESSION_COOKIE, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

// ============================================================================
// PUBLIC STOREFRONT API
// ============================================================================
app.get('/api/store/bootstrap', (_req, res) => {
  const settings = getAllSettings();
  const categories = (
    db
      .prepare('SELECT * FROM categories WHERE is_enabled = 1 ORDER BY sort_order ASC, id ASC')
      .all() as Array<Record<string, unknown>>
  ).map((c) => ({
    ...c,
    page_settings: safeJsonParse(c.page_settings_json as string, {}),
  }));

  const subcategories = db
    .prepare('SELECT * FROM subcategories WHERE is_enabled = 1 ORDER BY sort_order ASC, id ASC')
    .all();

  const nowIso = new Date().toISOString();
  const mainSlides = db
    .prepare(
      `SELECT * FROM main_sliders
       WHERE is_enabled = 1
       AND (start_at IS NULL OR start_at = '' OR start_at <= ?)
       AND (end_at IS NULL OR end_at = '' OR end_at >= ?)
       ORDER BY sort_order ASC, id ASC`,
    )
    .all(nowIso, nowIso);

  const categorySliders = db
    .prepare(
      `SELECT cs.*, c.name as category_name, c.slug as category_slug
       FROM category_sliders cs
       JOIN categories c ON cs.category_id = c.id
       WHERE cs.is_enabled = 1 AND c.is_enabled = 1
       ORDER BY cs.sort_order ASC, cs.id ASC`,
    )
    .all();

  const homepageSections = (
    db
      .prepare('SELECT * FROM homepage_sections WHERE is_enabled = 1 ORDER BY sort_order ASC, id ASC')
      .all() as Array<Record<string, unknown>>
  ).map((s) => ({
    ...s,
    config: safeJsonParse(s.config_json as string, {}),
  }));

  const banners = db
    .prepare('SELECT * FROM banners WHERE is_enabled = 1 ORDER BY sort_order ASC, id ASC')
    .all();

  const paymentMethods = (
    db
      .prepare('SELECT id, code, name, instructions, account_number, account_type, is_cod, is_enabled, sort_order FROM payment_methods WHERE is_enabled = 1 ORDER BY sort_order ASC')
      .all() as Array<Record<string, unknown>>
  ).map((p) => ({ ...p, api_config: {} }));

  const formsRaw = db
    .prepare('SELECT * FROM custom_forms WHERE is_enabled = 1 ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const fieldStmt = db.prepare('SELECT * FROM form_fields WHERE form_id = ? ORDER BY sort_order ASC, id ASC');
  const forms = formsRaw.map((f) => ({
    ...f,
    fields: (fieldStmt.all(f.id) as Array<Record<string, unknown>>).map((fld) => ({
      ...fld,
      options: safeJsonParse(fld.options_json as string, []),
      validation: safeJsonParse(fld.validation_json as string, {}),
    })),
  }));

  const productsRaw = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug, s.name as subcategory_name
       FROM products p
       JOIN categories c ON p.category_id = c.id
       LEFT JOIN subcategories s ON p.subcategory_id = s.id
       WHERE p.is_enabled = 1 AND c.is_enabled = 1
       ORDER BY p.sort_order ASC, p.id DESC`,
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    settings,
    categories,
    subcategories,
    mainSlides,
    categorySliders,
    homepageSections,
    banners,
    paymentMethods,
    forms,
    products: hydrateProducts(productsRaw),
  });
});

app.get('/api/store/products', (req, res) => {
  const q = sanitizeText(req.query['q'], 100).toLowerCase();
  const categorySlug = sanitizeText(req.query['category'], 100);
  const subcategoryId = Number(req.query['subcategoryId'] || 0);
  const minPrice = Number(req.query['minPrice'] || 0);
  const maxPrice = Number(req.query['maxPrice'] || 0);
  const sort = sanitizeText(req.query['sort'], 30) || 'latest';

  const conditions: string[] = ['p.is_enabled = 1', 'c.is_enabled = 1'];
  const params: unknown[] = [];

  if (q) {
    conditions.push('(LOWER(p.name) LIKE ? OR LOWER(p.short_desc) LIKE ? OR LOWER(c.name) LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (categorySlug) {
    conditions.push('c.slug = ?');
    params.push(categorySlug);
  }
  if (subcategoryId > 0) {
    conditions.push('p.subcategory_id = ?');
    params.push(subcategoryId);
  }
  if (minPrice > 0) {
    conditions.push('COALESCE(p.discount_price, p.regular_price) >= ?');
    params.push(minPrice);
  }
  if (maxPrice > 0) {
    conditions.push('COALESCE(p.discount_price, p.regular_price) <= ?');
    params.push(maxPrice);
  }

  let orderBy = 'p.id DESC';
  if (sort === 'featured') orderBy = 'p.is_featured DESC, p.sort_order ASC, p.id DESC';
  else if (sort === 'best_selling') orderBy = 'p.sales_count DESC, p.id DESC';
  else if (sort === 'price_asc') orderBy = 'COALESCE(p.discount_price, p.regular_price) ASC';
  else if (sort === 'price_desc') orderBy = 'COALESCE(p.discount_price, p.regular_price) DESC';
  else if (sort === 'manual') orderBy = 'p.sort_order ASC, p.id ASC';

  const sql = `
    SELECT p.*, c.name as category_name, c.slug as category_slug, s.name as subcategory_name
    FROM products p
    JOIN categories c ON p.category_id = c.id
    LEFT JOIN subcategories s ON p.subcategory_id = s.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${orderBy}
  `;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({ products: hydrateProducts(rows) });
});

app.get('/api/store/products/:slugOrId', (req, res) => {
  const param = sanitizeText(req.params.slugOrId, 120);
  const row = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug, s.name as subcategory_name
       FROM products p
       JOIN categories c ON p.category_id = c.id
       LEFT JOIN subcategories s ON p.subcategory_id = s.id
       WHERE (p.slug = ? OR p.id = ?) AND p.is_enabled = 1`,
    )
    .get(param, Number(param) || -1) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const [hydrated] = hydrateProducts([row]);
  res.json({ product: hydrated });
});

app.post('/api/store/coupons/validate', rateLimit(30, 60_000), (req, res) => {
  const code = sanitizeText(req.body?.code, 40).toUpperCase();
  const subtotal = Number(req.body?.subtotal || 0);
  if (!code) {
    res.status(400).json({ error: 'Enter a coupon code.' });
    return;
  }
  const coupon = db
    .prepare('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_enabled = 1')
    .get(code) as
    | { code: string; discount_type: string; discount_value: number; min_order: number; expires_at: string | null }
    | undefined;

  if (!coupon) {
    res.status(404).json({ error: 'Coupon code is invalid or expired.' });
    return;
  }
  if (coupon.expires_at && coupon.expires_at < new Date().toISOString()) {
    res.status(400).json({ error: 'This coupon has expired.' });
    return;
  }
  if (subtotal < coupon.min_order) {
    res.status(400).json({ error: `Minimum order of ${coupon.min_order} required for this coupon.` });
    return;
  }

  const discountAmount =
    coupon.discount_type === 'percent'
      ? Math.round((subtotal * coupon.discount_value) / 100)
      : Math.min(subtotal, coupon.discount_value);

  res.json({ valid: true, code: coupon.code, discountAmount });
});

// Authoritative Order Submission (handles both Shopping Cart Checkout & Category Custom Order Forms)
app.post('/api/store/orders', rateLimit(20, 60_000), requireSameOrigin, (req, res) => {
  const customer = getCustomerFromRequest(req);
  const body = req.body || {};

  const orderType = body.orderType === 'custom_form' ? 'custom_form' : 'cart';
  const customerName = sanitizeText(body.customerName, 120);
  const customerEmail = sanitizeText(body.customerEmail, 160);
  const customerPhone = sanitizeText(body.customerPhone, 40);
  const shippingAddress = sanitizeText(body.shippingAddress, 400);
  const customerNote = sanitizeText(body.customerNote, 600);
  const paymentReference = sanitizeText(body.paymentReference, 120);
  const couponCode = sanitizeText(body.couponCode, 40).toUpperCase();
  const paymentMethodId = Number(body.paymentMethodId || 0);

  if (!customerName || !customerPhone) {
    res.status(400).json({ error: 'Customer name and mobile/contact number are required.' });
    return;
  }

  const paymentMethod = db
    .prepare('SELECT * FROM payment_methods WHERE (id = ? OR LOWER(name) = LOWER(?)) AND is_enabled = 1')
    .get(paymentMethodId, sanitizeText(body.paymentMethodName, 80)) as
    | { id: number; code: string; name: string; is_cod: number }
    | undefined;

  if (!paymentMethod) {
    res.status(400).json({ error: 'Please select a valid payment method.' });
    return;
  }

  const settings = getAllSettings();
  const website = (settings.website || {}) as { deliveryFee?: number; freeDeliveryThreshold?: number };
  const baseDeliveryFee = Number(website.deliveryFee ?? 80);
  const freeThreshold = Number(website.freeDeliveryThreshold ?? 2500);

  const itemsToSave: Array<{
    product_id: number | null;
    product_name: string;
    product_type: 'physical' | 'digital';
    variation: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    custom_data: Record<string, unknown>;
  }> = [];

  let hasPhysical = false;

  if (orderType === 'cart') {
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Your cart is empty.' });
      return;
    }

    const productStmt = db.prepare('SELECT * FROM products WHERE id = ? AND is_enabled = 1');
    for (const item of rawItems) {
      const pid = Number(item?.productId || 0);
      const qty = Math.max(1, Math.min(99, Math.floor(Number(item?.quantity || 1))));
      const variation = sanitizeText(item?.variation, 120);
      const prod = productStmt.get(pid) as
        | {
            id: number;
            name: string;
            product_type: 'physical' | 'digital';
            regular_price: number;
            discount_price: number | null;
            stock_qty: number;
            stock_status: string;
          }
        | undefined;

      if (!prod) {
        res.status(400).json({ error: 'One or more products in your cart are no longer available.' });
        return;
      }
      if (prod.stock_status === 'out_of_stock') {
        res.status(400).json({ error: `${prod.name} is currently out of stock.` });
        return;
      }

      if (prod.product_type === 'physical') hasPhysical = true;
      const unitPrice = prod.discount_price !== null && prod.discount_price > 0 ? prod.discount_price : prod.regular_price;
      itemsToSave.push({
        product_id: prod.id,
        product_name: prod.name,
        product_type: prod.product_type,
        variation,
        quantity: qty,
        unit_price: unitPrice,
        line_total: Math.round(unitPrice * qty),
        custom_data: {},
      });
    }

    if (hasPhysical && !shippingAddress) {
      res.status(400).json({ error: 'Delivery address is required for physical products.' });
      return;
    }
  } else {
    // Custom category order form submission
    const formSubmission = (typeof body.formSubmission === 'object' && body.formSubmission !== null
      ? body.formSubmission
      : {}) as Record<string, unknown>;
    const categorySlug = sanitizeText(body.categorySlug, 100);
    const productId = Number(body.productId || 0);

    let matchedProd:
      | { id: number; name: string; product_type: 'physical' | 'digital'; regular_price: number; discount_price: number | null }
      | undefined;

    if (productId > 0) {
      matchedProd = db
        .prepare('SELECT id, name, product_type, regular_price, discount_price FROM products WHERE id = ?')
        .get(productId) as typeof matchedProd;
    } else if (typeof formSubmission['product_name'] === 'string' || typeof formSubmission['product_selection'] === 'string') {
      const pname = sanitizeText(formSubmission['product_name'] || formSubmission['product_selection'], 160);
      matchedProd = db
        .prepare('SELECT id, name, product_type, regular_price, discount_price FROM products WHERE LOWER(name) LIKE LOWER(?) LIMIT 1')
        .get(`%${pname.slice(0, 24)}%`) as typeof matchedProd;
    }

    const qty = Math.max(1, Math.min(100000, Math.floor(Number(formSubmission['quantity'] || body.quantity || 1))));
    let unitPrice = 0;
    let prodName = sanitizeText(body.itemTitle, 160) || 'Custom Order Request';
    let prodType: 'physical' | 'digital' = categorySlug === 'general-products' ? 'physical' : 'digital';

    if (matchedProd) {
      unitPrice =
        matchedProd.discount_price !== null && matchedProd.discount_price > 0
          ? matchedProd.discount_price
          : matchedProd.regular_price;
      prodName = matchedProd.name;
      prodType = matchedProd.product_type;
    } else if (categorySlug === 'mobile-recharge' && Number(formSubmission['recharge_amount']) > 0) {
      unitPrice = Math.min(50000, Math.max(10, Number(formSubmission['recharge_amount'])));
      prodName = `${sanitizeText(formSubmission['mobile_operator'], 40) || 'Mobile'} Recharge (${sanitizeText(formSubmission['recharge_type'], 20) || 'Prepaid'})`;
    } else if (categorySlug === 'free-fire-diamond-top-up') {
      const packName = sanitizeText(formSubmission['diamond_package'], 80);
      const packPrices: Record<string, number> = {
        '115 Diamonds': 85,
        '240 Diamonds': 175,
        '610 Diamonds': 415,
        '1240 Diamonds': 830,
        '2530 Diamonds': 1680,
        'Weekly Membership': 165,
        'Monthly Membership': 760,
      };
      unitPrice = packPrices[packName] || 415;
      prodName = `Free Fire ${packName || 'Diamond Top-Up'}`;
    } else if (categorySlug === 'smm-panel') {
      unitPrice = Math.max(50, Math.round((qty / 1000) * 280));
      prodName = `${sanitizeText(formSubmission['platform'], 40)} — ${sanitizeText(formSubmission['service_selection'], 80)}`;
    } else {
      unitPrice = Number(body.estimatedPrice || 0);
    }

    if (prodType === 'physical') hasPhysical = true;
    const isSmmPerUnit = categorySlug === 'smm-panel';
    const finalQty = isSmmPerUnit ? 1 : qty;
    const lineTotal = isSmmPerUnit ? unitPrice : Math.round(unitPrice * finalQty);

    itemsToSave.push({
      product_id: matchedProd?.id ?? null,
      product_name: prodName,
      product_type: prodType,
      variation: sanitizeText(formSubmission['product_variation'] || formSubmission['package_selection'] || formSubmission['package'], 120),
      quantity: finalQty,
      unit_price: unitPrice,
      line_total: lineTotal,
      custom_data: formSubmission,
    });
  }

  const subtotal = itemsToSave.reduce((acc, it) => acc + it.line_total, 0);

  let discountAmount = 0;
  if (couponCode) {
    const coupon = db
      .prepare('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_enabled = 1')
      .get(couponCode) as
      | { discount_type: string; discount_value: number; min_order: number; expires_at: string | null }
      | undefined;
    if (coupon && subtotal >= coupon.min_order && (!coupon.expires_at || coupon.expires_at >= new Date().toISOString())) {
      discountAmount =
        coupon.discount_type === 'percent'
          ? Math.round((subtotal * coupon.discount_value) / 100)
          : Math.min(subtotal, coupon.discount_value);
    }
  }

  const deliveryCharge = hasPhysical && subtotal - discountAmount < freeThreshold ? baseDeliveryFee : 0;
  const totalAmount = Math.max(0, subtotal - discountAmount + deliveryCharge);

  // Payment status is NEVER falsely marked paid for manual/mobile methods
  const paymentStatus = paymentMethod.is_cod
    ? 'pending'
    : paymentReference
      ? 'awaiting_verification'
      : 'pending';

  const orderCode = `EXP-${Date.now().toString(36).toUpperCase().slice(-5)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const trackingHistory = [
    {
      status: 'pending',
      note: paymentMethod.is_cod
        ? 'Order placed with Cash on Delivery. Pending confirmation.'
        : paymentReference
          ? `Order received with payment reference (${paymentReference}). Verification pending.`
          : 'Order received. Awaiting payment verification.',
      timestamp: new Date().toISOString(),
    },
  ];

  const tx = db.transaction(() => {
    const orderRes = db
      .prepare(
        `INSERT INTO orders (
          order_code, customer_id, customer_name, customer_email, customer_phone,
          shipping_address, order_type, subtotal, discount_amount, delivery_charge, total_amount,
          payment_method_id, payment_method_name, payment_status, order_status,
          payment_reference, customer_note, form_submission_json, tracking_history_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
      )
      .run(
        orderCode,
        customer?.id ?? null,
        customerName,
        customerEmail || customer?.email || '',
        customerPhone,
        shippingAddress,
        orderType,
        subtotal,
        discountAmount,
        deliveryCharge,
        totalAmount,
        paymentMethod.id,
        paymentMethod.name,
        paymentStatus,
        paymentReference,
        customerNote,
        JSON.stringify(body.formSubmission || {}),
        JSON.stringify(trackingHistory),
      );

    const orderId = Number(orderRes.lastInsertRowid);
    const insertItem = db.prepare(`
      INSERT INTO order_items (order_id, product_id, product_name, product_type, variation, quantity, unit_price, line_total, custom_data_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updateProductSales = db.prepare(
      'UPDATE products SET sales_count = sales_count + ?, stock_qty = MAX(0, stock_qty - ?) WHERE id = ?',
    );

    for (const item of itemsToSave) {
      insertItem.run(
        orderId,
        item.product_id,
        item.product_name,
        item.product_type,
        item.variation,
        item.quantity,
        item.unit_price,
        item.line_total,
        JSON.stringify(item.custom_data),
      );
      if (item.product_id) {
        updateProductSales.run(item.quantity, item.product_type === 'physical' ? item.quantity : 0, item.product_id);
      }
    }

    if (customer) {
      const earnedPoints = Math.max(1, Math.floor(totalAmount / 100));
      db.prepare('UPDATE customers SET loyalty_points = loyalty_points + ? WHERE id = ?').run(
        earnedPoints,
        customer.id,
      );
    }

    return orderId;
  });

  const orderId = tx();
  const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
  const createdItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);

  res.status(201).json({
    order: {
      ...createdOrder,
      form_submission: safeJsonParse(createdOrder.form_submission_json as string, {}),
      tracking_history: safeJsonParse(createdOrder.tracking_history_json as string, []),
      items: createdItems,
    },
  });
});

app.get('/api/store/orders/track/:orderCode', rateLimit(30, 60_000), (req, res) => {
  const orderCode = sanitizeText(req.params.orderCode, 40).toUpperCase();
  const phone = sanitizeText(req.query['phone'], 40);
  const order = db.prepare('SELECT * FROM orders WHERE UPPER(order_code) = ?').get(orderCode) as
    | Record<string, unknown>
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'No order found with that Order ID.' });
    return;
  }

  const loggedCustomer = getCustomerFromRequest(req);
  const isOwner = loggedCustomer && (order.customer_id === loggedCustomer.id || String(order.customer_email).toLowerCase() === loggedCustomer.email);
  const phoneMatches = phone && String(order.customer_phone).replace(/\D/g, '').endsWith(phone.replace(/\D/g, '').slice(-6));

  if (!isOwner && !phoneMatches) {
    // Return limited public summary until phone digits or account match
    res.json({
      requiresVerification: true,
      order: {
        order_code: order.order_code,
        order_status: order.order_status,
        payment_status: order.payment_status,
        created_at: order.created_at,
        tracking_history: safeJsonParse(order.tracking_history_json as string, []),
      },
    });
    return;
  }

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  res.json({
    requiresVerification: false,
    order: {
      ...order,
      form_submission: safeJsonParse(order.form_submission_json as string, {}),
      tracking_history: safeJsonParse(order.tracking_history_json as string, []),
      items,
    },
  });
});

// ============================================================================
// ADMIN DASHBOARD ROUTES (All protected by requireAdmin + requireSameOrigin)
// ============================================================================
app.use('/api/admin', requireAdmin);

// 1. Overview & Analytics
app.get('/api/admin/overview', (_req, res) => {
  const totalOrders = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
  const pendingOrders = (db.prepare("SELECT COUNT(*) as c FROM orders WHERE order_status = 'pending'").get() as { c: number }).c;
  const processingOrders = (db.prepare("SELECT COUNT(*) as c FROM orders WHERE order_status = 'processing'").get() as { c: number }).c;
  const completedOrders = (db.prepare("SELECT COUNT(*) as c FROM orders WHERE order_status = 'completed'").get() as { c: number }).c;
  const cancelledOrders = (db.prepare("SELECT COUNT(*) as c FROM orders WHERE order_status = 'cancelled'").get() as { c: number }).c;
  const totalRevenue = (db.prepare("SELECT COALESCE(SUM(total_amount), 0) as s FROM orders WHERE order_status != 'cancelled'").get() as { s: number }).s;
  const totalCustomers = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;
  const totalProducts = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
  const totalCategories = (db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number }).c;

  const recentOrders = db
    .prepare('SELECT id, order_code, customer_name, total_amount, order_status, payment_status, payment_method_name, created_at FROM orders ORDER BY id DESC LIMIT 8')
    .all();

  const categoryBreakdown = db
    .prepare(
      `SELECT c.name, COUNT(p.id) as product_count, COALESCE(SUM(p.sales_count), 0) as total_sales
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id
       GROUP BY c.id
       ORDER BY c.sort_order ASC`,
    )
    .all();

  res.json({
    metrics: {
      totalOrders,
      pendingOrders,
      processingOrders,
      completedOrders,
      cancelledOrders,
      totalRevenue,
      totalCustomers,
      totalProducts,
      totalCategories,
    },
    recentOrders,
    categoryBreakdown,
  });
});

// File Upload
app.post('/api/admin/upload', requireSameOrigin, upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No image file provided.' });
    return;
  }
  const admin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const fileUrl = `/uploads/${req.file.filename}`;
  logAdminAction(admin.email, 'upload_media', 'file', req.file.filename, fileUrl);
  res.json({ url: fileUrl });
});

// 2. Categories CRUD
app.get('/api/admin/categories', (_req, res) => {
  const rows = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC').all() as Array<Record<string, unknown>>;
  res.json({
    categories: rows.map((c) => ({
      ...c,
      page_settings: safeJsonParse(c.page_settings_json as string, {}),
    })),
  });
});

app.post('/api/admin/categories', requireSameOrigin, (req, res) => {
  const admin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const name = sanitizeText(req.body?.name, 100);
  if (!name) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const slug = sanitizeText(req.body?.slug, 100) || slugify(name);
  const description = sanitizeText(req.body?.description, 500);
  const iconName = sanitizeText(req.body?.icon_name, 50) || 'Package';
  const iconUrl = sanitizeText(req.body?.icon_url, 300);
  const bannerUrl = sanitizeText(req.body?.banner_url, 300);
  if (!isSafeUrl(iconUrl) || !isSafeUrl(bannerUrl)) {
    res.status(400).json({ error: 'Invalid media URL.' });
    return;
  }
  const sortOrder = Number(req.body?.sort_order ?? 99);
  const isEnabled = req.body?.is_enabled ? 1 : 0;
  const formId = req.body?.form_id ? Number(req.body.form_id) : null;
  const pageSettings = JSON.stringify(req.body?.page_settings || { cardColumns: 3, showBanner: true, showCategorySlider: true, showOrderForm: true });

  const result = db
    .prepare(
      `INSERT INTO categories (slug, name, description, icon_name, icon_url, banner_url, sort_order, is_enabled, page_settings_json, form_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(slug, name, description, iconName, iconUrl, bannerUrl, sortOrder, isEnabled, pageSettings, formId);

  const catId = Number(result.lastInsertRowid);
  // Create default slider config for new category automatically
  db.prepare(
    'INSERT OR IGNORE INTO category_sliders (category_id, title, sort_order) VALUES (?, ?, ?)',
  ).run(catId, name, sortOrder);

  logAdminAction(admin.email, 'create_category', 'category', catId, name);
  res.status(201).json({ id: catId });
});

app.put('/api/admin/categories/:id', requireSameOrigin, (req, res) => {
  const admin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const id = Number(req.params.id);
  const name = sanitizeText(req.body?.name, 100);
  const slug = sanitizeText(req.body?.slug, 100) || slugify(name);
  const description = sanitizeText(req.body?.description, 500);
  const iconName = sanitizeText(req.body?.icon_name, 50) || 'Package';
  const iconUrl = sanitizeText(req.body?.icon_url, 300);
  const bannerUrl = sanitizeText(req.body?.banner_url, 300);
  if (!isSafeUrl(iconUrl) || !isSafeUrl(bannerUrl)) {
    res.status(400).json({ error: 'Invalid media URL.' });
    return;
  }
  const sortOrder = Number(req.body?.sort_order ?? 0);
  const isEnabled = req.body?.is_enabled ? 1 : 0;
  const formId = req.body?.form_id ? Number(req.body.form_id) : null;
  const pageSettings = JSON.stringify(req.body?.page_settings || {});

  db.prepare(
    `UPDATE categories SET slug=?, name=?, description=?, icon_name=?, icon_url=?, banner_url=?, sort_order=?, is_enabled=?, page_settings_json=?, form_id=? WHERE id=?`,
  ).run(slug, name, description, iconName, iconUrl, bannerUrl, sortOrder, isEnabled, pageSettings, formId, id);

  logAdminAction(admin.email, 'update_category', 'category', id, name);
  res.json({ ok: true });
});

app.delete('/api/admin/categories/:id', requireSameOrigin, (req, res) => {
  const admin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const id = Number(req.params.id);
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  logAdminAction(admin.email, 'delete_category', 'category', id);
  res.json({ ok: true });
});

// 3. Subcategories CRUD
app.get('/api/admin/subcategories', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT s.*, c.name as category_name FROM subcategories s
       JOIN categories c ON s.category_id = c.id
       ORDER BY s.category_id ASC, s.sort_order ASC`,
    )
    .all();
  res.json({ subcategories: rows });
});

app.post('/api/admin/subcategories', requireSameOrigin, (req, res) => {
  const name = sanitizeText(req.body?.name, 100);
  const categoryId = Number(req.body?.category_id);
  if (!name || !categoryId) {
    res.status(400).json({ error: 'Subcategory name and category are required.' });
    return;
  }
  const slug = sanitizeText(req.body?.slug, 100) || slugify(name);
  const resInsert = db
    .prepare('INSERT INTO subcategories (category_id, slug, name, description, sort_order, is_enabled) VALUES (?, ?, ?, ?, ?, ?)')
    .run(categoryId, slug, name, sanitizeText(req.body?.description, 300), Number(req.body?.sort_order ?? 1), req.body?.is_enabled ? 1 : 0);
  res.status(201).json({ id: Number(resInsert.lastInsertRowid) });
});

app.put('/api/admin/subcategories/:id', requireSameOrigin, (req, res) => {
  const id = Number(req.params.id);
  const name = sanitizeText(req.body?.name, 100);
  db.prepare('UPDATE subcategories SET category_id=?, slug=?, name=?, description=?, sort_order=?, is_enabled=? WHERE id=?').run(
    Number(req.body?.category_id),
    sanitizeText(req.body?.slug, 100) || slugify(name),
    name,
    sanitizeText(req.body?.description, 300),
    Number(req.body?.sort_order ?? 1),
    req.body?.is_enabled ? 1 : 0,
    id,
  );
  res.json({ ok: true });
});

app.delete('/api/admin/subcategories/:id', requireSameOrigin, (req, res) => {
  db.prepare('DELETE FROM subcategories WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// 4. Products CRUD + Duplicate
app.get('/api/admin/products', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug, s.name as subcategory_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN subcategories s ON p.subcategory_id = s.id
       ORDER BY p.id DESC`,
    )
    .all() as Array<Record<string, unknown>>;
  res.json({ products: hydrateProducts(rows) });
});

app.post('/api/admin/products', requireSameOrigin, (req, res) => {
  const admin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const b = req.body || {};
  const name = sanitizeText(b.name, 160);
  const categoryId = Number(b.category_id);
  if (!name || !categoryId) {
    res.status(400).json({ error: 'Product name and category are required.' });
    return;
  }

  const baseSlug = sanitizeText(b.slug, 120) || slugify(name);
  const uniqueSlug = db.prepare('SELECT id FROM products WHERE slug = ?').get(baseSlug)
    ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`
    : baseSlug;

  const images = Array.isArray(b.images) ? b.images : [];
  for (const img of images) {
    if (img?.image_url && !isAllowedProductImageUrl(String(img.image_url))) {
      res.status(400).json({
        error: 'Direct uploads are disabled for products. Host the image on Postimages and paste the Direct Link (https://i.postimg.cc/...).',
      });
      return;
    }
  }

  const tx = db.transaction(() => {
    const r = db
      .prepare(
        `INSERT INTO products (
          category_id, subcategory_id, slug, name, short_desc, description, product_type,
          regular_price, discount_price, stock_qty, stock_status, is_featured, is_new_arrival,
          is_best_seller, is_enabled, sort_order, variations_json, specs_json, form_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        categoryId,
        b.subcategory_id ? Number(b.subcategory_id) : null,
        uniqueSlug,
        name,
        sanitizeText(b.short_desc, 300),
        sanitizeText(b.description, 3000),
        b.product_type === 'digital' ? 'digital' : 'physical',
        Number(b.regular_price || 0),
        b.discount_price !== null && b.discount_price !== '' && Number(b.discount_price) > 0 ? Number(b.discount_price) : null,
        Number(b.stock_qty ?? 100),
        sanitizeText(b.stock_status, 30) || 'in_stock',
        b.is_featured ? 1 : 0,
        b.is_new_arrival ? 1 : 0,
        b.is_best_seller ? 1 : 0,
        b.is_enabled === 0 || b.is_enabled === false ? 0 : 1,
        Number(b.sort_order ?? 0),
        JSON.stringify(Array.isArray(b.variations) ? b.variations : []),
        JSON.stringify(Array.isArray(b.specs) ? b.specs : []),
        b.form_id ? Number(b.form_id) : null,
      );

    const pid = Number(r.lastInsertRowid);
    const insImg = db.prepare(
      'INSERT INTO product_images (product_id, image_url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, ?)',
    );
    images.forEach((img: { image_url: string; alt_text?: string; is_primary?: number }, idx: number) => {
      if (img?.image_url) {
        insImg.run(pid, sanitizeText(img.image_url, 400), sanitizeText(img.alt_text || name, 160), idx === 0 || img.is_primary ? 1 : 0, idx + 1);
      }
    });
    return pid;
  });

  const pid = tx();
  logAdminAction(admin.email, 'create_product', 'product', pid, name);
  res.status(201).json({ id: pid });
});

app.put('/api/admin/products/:id', requireSameOrigin, (req, res) => {
  const admin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const id = Number(req.params.id);
  const b = req.body || {};
  const name = sanitizeText(b.name, 160);
  const images = Array.isArray(b.images) ? b.images : [];
  for (const img of images) {
    if (img?.image_url && !isAllowedProductImageUrl(String(img.image_url))) {
      res.status(400).json({
        error: 'Direct uploads are disabled for products. Host the image on Postimages and paste the Direct Link (https://i.postimg.cc/...).',
      });
      return;
    }
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE products SET
        category_id=?, subcategory_id=?, slug=?, name=?, short_desc=?, description=?, product_type=?,
        regular_price=?, discount_price=?, stock_qty=?, stock_status=?, is_featured=?, is_new_arrival=?,
        is_best_seller=?, is_enabled=?, sort_order=?, variations_json=?, specs_json=?, form_id=?
       WHERE id=?`,
    ).run(
      Number(b.category_id),
      b.subcategory_id ? Number(b.subcategory_id) : null,
      sanitizeText(b.slug, 120) || slugify(name),
      name,
      sanitizeText(b.short_desc, 300),
      sanitizeText(b.description, 3000),
      b.product_type === 'digital' ? 'digital' : 'physical',
      Number(b.regular_price || 0),
      b.discount_price !== null && b.discount_price !== '' && Number(b.discount_price) > 0 ? Number(b.discount_price) : null,
      Number(b.stock_qty ?? 100),
      sanitizeText(b.stock_status, 30) || 'in_stock',
      b.is_featured ? 1 : 0,
      b.is_new_arrival ? 1 : 0,
      b.is_best_seller ? 1 : 0,
      b.is_enabled === 0 || b.is_enabled === false ? 0 : 1,
      Number(b.sort_order ?? 0),
      JSON.stringify(Array.isArray(b.variations) ? b.variations : []),
      JSON.stringify(Array.isArray(b.specs) ? b.specs : []),
      b.form_id ? Number(b.form_id) : null,
      id,
    );

    if (Array.isArray(b.images)) {
      db.prepare('DELETE FROM product_images WHERE product_id = ?').run(id);
      const insImg = db.prepare(
        'INSERT INTO product_images (product_id, image_url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, ?)',
      );
      images.forEach((img: { image_url: string; alt_text?: string; is_primary?: number }, idx: number) => {
        if (img?.image_url) {
          insImg.run(id, sanitizeText(img.image_url, 400), sanitizeText(img.alt_text || name, 160), idx === 0 || img.is_primary ? 1 : 0, idx + 1);
        }
      });
    }
  })();

  logAdminAction(admin.email, 'update_product', 'product', id, name);
  res.json({ ok: true });
});

app.post('/api/admin/products/:id/duplicate', requireSameOrigin, (req, res) => {
  const admin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const id = Number(req.params.id);
  const orig = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!orig) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const imgs = db.prepare('SELECT * FROM product_images WHERE product_id = ?').all(id) as Array<Record<string, unknown>>;
  const newName = `${orig.name} (Copy)`;
  const newSlug = `${orig.slug}-copy-${crypto.randomBytes(2).toString('hex')}`;
  const resIns = db
    .prepare(
      `INSERT INTO products (
        category_id, subcategory_id, slug, name, short_desc, description, product_type,
        regular_price, discount_price, stock_qty, stock_status, is_featured, is_new_arrival,
        is_best_seller, is_enabled, sort_order, variations_json, specs_json, form_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      orig.category_id,
      orig.subcategory_id,
      newSlug,
      newName,
      orig.short_desc,
      orig.description,
      orig.product_type,
      orig.regular_price,
      orig.discount_price,
      orig.stock_qty,
      orig.stock_status,
      orig.is_featured,
      orig.is_new_arrival,
      orig.is_best_seller,
      0,
      orig.sort_order,
      orig.variations_json,
      orig.specs_json,
      orig.form_id,
    );
  const newId = Number(resIns.lastInsertRowid);
  const insImg = db.prepare(
    'INSERT INTO product_images (product_id, image_url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, ?)',
  );
  imgs.forEach((im) => insImg.run(newId, im.image_url, im.alt_text, im.is_primary, im.sort_order));
  logAdminAction(admin.email, 'duplicate_product', 'product', newId, newName);
  res.status(201).json({ id: newId });
});

app.delete('/api/admin/products/:id', requireSameOrigin, (req, res) => {
  const admin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const id = Number(req.params.id);
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  logAdminAction(admin.email, 'delete_product', 'product', id);
  res.json({ ok: true });
});

// 5. Homepage Builder
app.get('/api/admin/homepage-sections', (_req, res) => {
  const rows = db.prepare('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC').all() as Array<Record<string, unknown>>;
  res.json({
    sections: rows.map((r) => ({ ...r, config: safeJsonParse(r.config_json as string, {}) })),
  });
});

app.post('/api/admin/homepage-sections', requireSameOrigin, (req, res) => {
  const b = req.body || {};
  const title = sanitizeText(b.title, 120);
  const sectionKey = sanitizeText(b.section_key, 80) || `sec_${Date.now()}`;
  const r = db
    .prepare(
      'INSERT INTO homepage_sections (section_key, title, subtitle, section_type, category_id, banner_image_url, banner_link, config_json, sort_order, is_enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
      sectionKey,
      title,
      sanitizeText(b.subtitle, 300),
      sanitizeText(b.section_type, 50) || 'featured_products',
      b.category_id ? Number(b.category_id) : null,
      sanitizeText(b.banner_image_url, 400),
      sanitizeText(b.banner_link, 400),
      JSON.stringify(b.config || {}),
      Number(b.sort_order ?? 99),
      b.is_enabled === 0 || b.is_enabled === false ? 0 : 1,
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/admin/homepage-sections/:id', requireSameOrigin, (req, res) => {
  const b = req.body || {};
  db.prepare(
    'UPDATE homepage_sections SET title=?, subtitle=?, section_type=?, category_id=?, banner_image_url=?, banner_link=?, config_json=?, sort_order=?, is_enabled=? WHERE id=?',
  ).run(
    sanitizeText(b.title, 120),
    sanitizeText(b.subtitle, 300),
    sanitizeText(b.section_type, 50),
    b.category_id ? Number(b.category_id) : null,
    sanitizeText(b.banner_image_url, 400),
    sanitizeText(b.banner_link, 400),
    JSON.stringify(b.config || {}),
    Number(b.sort_order ?? 0),
    b.is_enabled ? 1 : 0,
    Number(req.params.id),
  );
  res.json({ ok: true });
});

app.delete('/api/admin/homepage-sections/:id', requireSameOrigin, (req, res) => {
  db.prepare('DELETE FROM homepage_sections WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// 6. Main Slider Management
app.get('/api/admin/main-sliders', (_req, res) => {
  res.json({ slides: db.prepare('SELECT * FROM main_sliders ORDER BY sort_order ASC, id ASC').all() });
});

app.post('/api/admin/main-sliders', requireSameOrigin, (req, res) => {
  const b = req.body || {};
  const desktopImg = sanitizeText(b.desktop_image_url, 400);
  if (!desktopImg || !isSafeUrl(desktopImg)) {
    res.status(400).json({ error: 'Valid desktop slide image URL is required.' });
    return;
  }
  const r = db
    .prepare(
      'INSERT INTO main_sliders (title, subtitle, cta_label, cta_link, desktop_image_url, mobile_image_url, sort_order, duration_ms, start_at, end_at, is_enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
      sanitizeText(b.title, 160),
      sanitizeText(b.subtitle, 400),
      sanitizeText(b.cta_label, 60),
      sanitizeText(b.cta_link, 300),
      desktopImg,
      sanitizeText(b.mobile_image_url, 400) || desktopImg,
      Number(b.sort_order ?? 1),
      Number(b.duration_ms ?? 5500),
      sanitizeText(b.start_at, 40) || null,
      sanitizeText(b.end_at, 40) || null,
      b.is_enabled === 0 || b.is_enabled === false ? 0 : 1,
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/admin/main-sliders/:id', requireSameOrigin, (req, res) => {
  const b = req.body || {};
  const desktopImg = sanitizeText(b.desktop_image_url, 400);
  if (!desktopImg || !isSafeUrl(desktopImg)) {
    res.status(400).json({ error: 'Valid desktop slide image URL is required.' });
    return;
  }
  db.prepare(
    'UPDATE main_sliders SET title=?, subtitle=?, cta_label=?, cta_link=?, desktop_image_url=?, mobile_image_url=?, sort_order=?, duration_ms=?, start_at=?, end_at=?, is_enabled=? WHERE id=?',
  ).run(
    sanitizeText(b.title, 160),
    sanitizeText(b.subtitle, 400),
    sanitizeText(b.cta_label, 60),
    sanitizeText(b.cta_link, 300),
    desktopImg,
    sanitizeText(b.mobile_image_url, 400) || desktopImg,
    Number(b.sort_order ?? 1),
    Number(b.duration_ms ?? 5500),
    sanitizeText(b.start_at, 40) || null,
    sanitizeText(b.end_at, 40) || null,
    b.is_enabled ? 1 : 0,
    Number(req.params.id),
  );
  res.json({ ok: true });
});

app.delete('/api/admin/main-sliders/:id', requireSameOrigin, (req, res) => {
  db.prepare('DELETE FROM main_sliders WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// 7. Category Slider Management
app.get('/api/admin/category-sliders', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT cs.*, c.name as category_name, c.slug as category_slug
       FROM category_sliders cs
       JOIN categories c ON cs.category_id = c.id
       ORDER BY cs.sort_order ASC, cs.id ASC`,
    )
    .all();
  res.json({ sliders: rows });
});

app.put('/api/admin/category-sliders/:id', requireSameOrigin, (req, res) => {
  const b = req.body || {};
  db.prepare(
    `UPDATE category_sliders SET title=?, products_per_slider=?, speed_ms=?, autoplay=?, ordering_mode=?, card_design=?, section_bg=?, is_enabled=?, nav_style=?, sort_order=? WHERE id=?`,
  ).run(
    sanitizeText(b.title, 120),
    Math.max(2, Math.min(24, Number(b.products_per_slider ?? 8))),
    Math.max(1500, Number(b.speed_ms ?? 4500)),
    b.autoplay ? 1 : 0,
    sanitizeText(b.ordering_mode, 30) || 'featured',
    sanitizeText(b.card_design, 30) || 'standard',
    sanitizeText(b.section_bg, 60) || 'transparent',
    b.is_enabled ? 1 : 0,
    sanitizeText(b.nav_style, 20) || 'both',
    Number(b.sort_order ?? 1),
    Number(req.params.id),
  );
  res.json({ ok: true });
});

// 8. Banner Management
app.get('/api/admin/banners', (_req, res) => {
  res.json({ banners: db.prepare('SELECT * FROM banners ORDER BY sort_order ASC, id ASC').all() });
});

app.post('/api/admin/banners', requireSameOrigin, (req, res) => {
  const b = req.body || {};
  const r = db
    .prepare('INSERT INTO banners (title, subtitle, image_url, link_url, placement, is_enabled, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(
      sanitizeText(b.title, 160),
      sanitizeText(b.subtitle, 300),
      sanitizeText(b.image_url, 400),
      sanitizeText(b.link_url, 300),
      sanitizeText(b.placement, 40) || 'homepage',
      b.is_enabled === 0 || b.is_enabled === false ? 0 : 1,
      Number(b.sort_order ?? 1),
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/admin/banners/:id', requireSameOrigin, (req, res) => {
  const b = req.body || {};
  db.prepare('UPDATE banners SET title=?, subtitle=?, image_url=?, link_url=?, placement=?, is_enabled=?, sort_order=? WHERE id=?').run(
    sanitizeText(b.title, 160),
    sanitizeText(b.subtitle, 300),
    sanitizeText(b.image_url, 400),
    sanitizeText(b.link_url, 300),
    sanitizeText(b.placement, 40) || 'homepage',
    b.is_enabled ? 1 : 0,
    Number(b.sort_order ?? 1),
    Number(req.params.id),
  );
  res.json({ ok: true });
});

app.delete('/api/admin/banners/:id', requireSameOrigin, (req, res) => {
  db.prepare('DELETE FROM banners WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// 9. Order Management
app.get('/api/admin/orders', (req, res) => {
  const status = sanitizeText(req.query['status'], 30);
  const rows = (
    status && status !== 'all'
      ? db.prepare('SELECT * FROM orders WHERE order_status = ? ORDER BY id DESC').all(status)
      : db.prepare('SELECT * FROM orders ORDER BY id DESC').all()
  ) as Array<Record<string, unknown>>;

  const itemStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  res.json({
    orders: rows.map((o) => ({
      ...o,
      form_submission: safeJsonParse(o.form_submission_json as string, {}),
      tracking_history: safeJsonParse(o.tracking_history_json as string, []),
      items: itemStmt.all(o.id),
    })),
  });
});

app.put('/api/admin/orders/:id', requireSameOrigin, (req, res) => {
  const admin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const orderStatus = sanitizeText(req.body?.order_status, 30) || String(existing.order_status);
  const paymentStatus = sanitizeText(req.body?.payment_status, 40) || String(existing.payment_status);
  const adminNotes = sanitizeText(req.body?.admin_notes, 1000);
  const trackingNote = sanitizeText(req.body?.tracking_note, 300);

  const history = safeJsonParse<Array<{ status: string; note: string; timestamp: string }>>(
    existing.tracking_history_json as string,
    [],
  );
  if (orderStatus !== existing.order_status || trackingNote) {
    history.push({
      status: orderStatus,
      note: trackingNote || `Order status updated to ${orderStatus}.`,
      timestamp: new Date().toISOString(),
    });
  }

  db.prepare(
    "UPDATE orders SET order_status=?, payment_status=?, admin_notes=?, tracking_history_json=?, updated_at=datetime('now') WHERE id=?",
  ).run(orderStatus, paymentStatus, adminNotes, JSON.stringify(history), id);

  logAdminAction(admin.email, 'update_order', 'order', String(existing.order_code), `${orderStatus} / ${paymentStatus}`);
  res.json({ ok: true });
});

// 10. Customer Management
app.get('/api/admin/customers', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.id, c.email, c.name, c.phone, c.address, c.avatar_url, c.loyalty_points, c.referral_code, c.created_at,
              COUNT(o.id) as order_count, COALESCE(SUM(o.total_amount), 0) as total_spent
       FROM customers c
       LEFT JOIN orders o ON o.customer_id = c.id
       GROUP BY c.id
       ORDER BY c.id DESC`,
    )
    .all();
  res.json({ customers: rows });
});

// 11. Payment Management
app.get('/api/admin/payment-methods', (_req, res) => {
  const rows = db.prepare('SELECT * FROM payment_methods ORDER BY sort_order ASC, id ASC').all() as Array<Record<string, unknown>>;
  res.json({
    paymentMethods: rows.map((p) => ({
      ...p,
      api_config: safeJsonParse(p.api_config_json as string, {}),
    })),
  });
});

app.post('/api/admin/payment-methods', requireSameOrigin, (req, res) => {
  const b = req.body || {};
  const name = sanitizeText(b.name, 80);
  const code = sanitizeText(b.code, 40) || slugify(name);
  const r = db
    .prepare(
      'INSERT INTO payment_methods (code, name, instructions, account_number, account_type, is_cod, is_enabled, sort_order, api_config_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
      code,
      name,
      sanitizeText(b.instructions, 1000),
      sanitizeText(b.account_number, 100),
      sanitizeText(b.account_type, 60) || 'Personal',
      b.is_cod ? 1 : 0,
      b.is_enabled === 0 || b.is_enabled === false ? 0 : 1,
      Number(b.sort_order ?? 10),
      JSON.stringify(b.api_config || {}),
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/admin/payment-methods/:id', requireSameOrigin, (req, res) => {
  const b = req.body || {};
  db.prepare(
    'UPDATE payment_methods SET name=?, instructions=?, account_number=?, account_type=?, is_cod=?, is_enabled=?, sort_order=?, api_config_json=? WHERE id=?',
  ).run(
    sanitizeText(b.name, 80),
    sanitizeText(b.instructions, 1000),
    sanitizeText(b.account_number, 100),
    sanitizeText(b.account_type, 60),
    b.is_cod ? 1 : 0,
    b.is_enabled ? 1 : 0,
    Number(b.sort_order ?? 1),
    JSON.stringify(b.api_config || {}),
    Number(req.params.id),
  );
  res.json({ ok: true });
});

// 12. Custom Form Builder
app.get('/api/admin/forms', (_req, res) => {
  const forms = db.prepare('SELECT * FROM custom_forms ORDER BY id ASC').all() as Array<Record<string, unknown>>;
  const fieldStmt = db.prepare('SELECT * FROM form_fields WHERE form_id = ? ORDER BY sort_order ASC, id ASC');
  res.json({
    forms: forms.map((f) => ({
      ...f,
      fields: (fieldStmt.all(f.id) as Array<Record<string, unknown>>).map((fld) => ({
        ...fld,
        options: safeJsonParse(fld.options_json as string, []),
        validation: safeJsonParse(fld.validation_json as string, {}),
      })),
    })),
  });
});

app.post('/api/admin/forms', requireSameOrigin, (req, res) => {
  const b = req.body || {};
  const name = sanitizeText(b.name, 120);
  if (!name) {
    res.status(400).json({ error: 'Form name is required.' });
    return;
  }

  const formId = db.transaction(() => {
    const r = db
      .prepare('INSERT INTO custom_forms (name, description, category_id, submit_label, is_enabled) VALUES (?, ?, ?, ?, ?)')
      .run(
        name,
        sanitizeText(b.description, 400),
        b.category_id ? Number(b.category_id) : null,
        sanitizeText(b.submit_label, 60) || 'Submit Order',
        b.is_enabled === 0 || b.is_enabled === false ? 0 : 1,
      );
    const fid = Number(r.lastInsertRowid);
    const insField = db.prepare(
      'INSERT INTO form_fields (form_id, field_key, label, field_type, placeholder, options_json, validation_json, is_required, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    const fields = Array.isArray(b.fields) ? b.fields : [];
    fields.forEach((fld: Record<string, unknown>, idx: number) => {
      const label = sanitizeText(fld.label, 120) || `Field ${idx + 1}`;
      const key = sanitizeText(fld.field_key, 80) || slugify(label).replace(/-/g, '_');
      insField.run(
        fid,
        key,
        label,
        sanitizeText(fld.field_type, 30) || 'text',
        sanitizeText(fld.placeholder, 200),
        JSON.stringify(Array.isArray(fld.options) ? fld.options : []),
        JSON.stringify(fld.validation || {}),
        fld.is_required ? 1 : 0,
        idx + 1,
      );
    });
    if (b.category_id) {
      db.prepare('UPDATE categories SET form_id = ? WHERE id = ?').run(fid, Number(b.category_id));
    }
    return fid;
  })();

  res.status(201).json({ id: formId });
});

app.put('/api/admin/forms/:id', requireSameOrigin, (req, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  db.transaction(() => {
    db.prepare('UPDATE custom_forms SET name=?, description=?, category_id=?, submit_label=?, is_enabled=? WHERE id=?').run(
      sanitizeText(b.name, 120),
      sanitizeText(b.description, 400),
      b.category_id ? Number(b.category_id) : null,
      sanitizeText(b.submit_label, 60) || 'Submit Order',
      b.is_enabled === 0 || b.is_enabled === false ? 0 : 1,
      id,
    );
    if (Array.isArray(b.fields)) {
      db.prepare('DELETE FROM form_fields WHERE form_id = ?').run(id);
      const insField = db.prepare(
        'INSERT INTO form_fields (form_id, field_key, label, field_type, placeholder, options_json, validation_json, is_required, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      b.fields.forEach((fld: Record<string, unknown>, idx: number) => {
        const label = sanitizeText(fld.label, 120) || `Field ${idx + 1}`;
        const key = sanitizeText(fld.field_key, 80) || slugify(label).replace(/-/g, '_');
        insField.run(
          id,
          key,
          label,
          sanitizeText(fld.field_type, 30) || 'text',
          sanitizeText(fld.placeholder, 200),
          JSON.stringify(Array.isArray(fld.options) ? fld.options : []),
          JSON.stringify(fld.validation || {}),
          fld.is_required ? 1 : 0,
          idx + 1,
        );
      });
    }
    if (b.category_id) {
      db.prepare('UPDATE categories SET form_id = ? WHERE id = ?').run(id, Number(b.category_id));
    }
  })();
  res.json({ ok: true });
});

app.delete('/api/admin/forms/:id', requireSameOrigin, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE categories SET form_id = NULL WHERE form_id = ?').run(id);
  db.prepare('DELETE FROM custom_forms WHERE id = ?').run(id);
  res.json({ ok: true });
});

// 13-19. Site Settings (Theme, Glass, Animations, Navigation, Footer, SEO, Website)
app.get('/api/admin/settings', (_req, res) => {
  res.json({ settings: getAllSettings() });
});

app.put('/api/admin/settings/:key', requireSameOrigin, (req, res) => {
  const admin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const key = sanitizeText(req.params.key, 40);
  const allowedKeys = ['website', 'theme', 'glass', 'animations', 'navigation', 'footer', 'seo'];
  if (!allowedKeys.includes(key)) {
    res.status(400).json({ error: 'Invalid settings section.' });
    return;
  }
  db.prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES (?, ?, datetime('now'))").run(
    key,
    JSON.stringify(req.body || {}),
  );
  logAdminAction(admin.email, 'update_settings', 'site_settings', key);
  res.json({ ok: true });
});

// Coupons management
app.get('/api/admin/coupons', (_req, res) => {
  res.json({ coupons: db.prepare('SELECT * FROM coupons ORDER BY id DESC').all() });
});

app.post('/api/admin/coupons', requireSameOrigin, (req, res) => {
  const b = req.body || {};
  const code = sanitizeText(b.code, 40).toUpperCase();
  if (!code) {
    res.status(400).json({ error: 'Coupon code required.' });
    return;
  }
  const r = db
    .prepare('INSERT INTO coupons (code, discount_type, discount_value, min_order, is_enabled, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(
      code,
      b.discount_type === 'fixed' ? 'fixed' : 'percent',
      Number(b.discount_value || 10),
      Number(b.min_order || 0),
      b.is_enabled === 0 ? 0 : 1,
      sanitizeText(b.expires_at, 40) || null,
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.delete('/api/admin/coupons/:id', requireSameOrigin, (req, res) => {
  db.prepare('DELETE FROM coupons WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// 20. Admin Profile, Security, Audit Logs & Full Database Backup
app.get('/api/admin/security', (_req, res) => {
  const admins = db
    .prepare('SELECT id, email, name, avatar_url, role, permissions_json, created_at, last_login_at FROM administrators ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const auditLogs = db
    .prepare('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT 50')
    .all();

  res.json({
    admins: admins.map((a) => ({
      ...a,
      permissions: safeJsonParse(a.permissions_json as string, ['all']),
    })),
    envAdminEmails: getAuthorizedAdminEmails(),
    auditLogs,
  });
});

app.post('/api/admin/security/admins', requireSameOrigin, (req, res) => {
  const currentAdmin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const name = sanitizeText(req.body?.name, 120) || 'Admin';
  const role = sanitizeText(req.body?.role, 40) || 'manager';
  const permissions = Array.isArray(req.body?.permissions) ? req.body.permissions : ['orders', 'products'];
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Valid Google account email is required.' });
    return;
  }
  const r = db
    .prepare('INSERT OR REPLACE INTO administrators (email, name, role, permissions_json) VALUES (?, ?, ?, ?)')
    .run(email, name, role, JSON.stringify(permissions));
  logAdminAction(currentAdmin.email, 'add_admin', 'administrator', email, role);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.delete('/api/admin/security/admins/:id', requireSameOrigin, (req, res) => {
  const currentAdmin = (req as Request & { admin: AuthenticatedAdmin }).admin;
  const id = Number(req.params.id);
  if (id === currentAdmin.id) {
    res.status(400).json({ error: 'You cannot remove your own active administrator account.' });
    return;
  }
  db.prepare('DELETE FROM administrators WHERE id = ?').run(id);
  logAdminAction(currentAdmin.email, 'remove_admin', 'administrator', id);
  res.json({ ok: true });
});

app.get('/api/admin/backup', (_req, res) => {
  const backup = {
    exportedAt: new Date().toISOString(),
    settings: getAllSettings(),
    categories: db.prepare('SELECT * FROM categories').all(),
    subcategories: db.prepare('SELECT * FROM subcategories').all(),
    products: db.prepare('SELECT * FROM products').all(),
    product_images: db.prepare('SELECT * FROM product_images').all(),
    main_sliders: db.prepare('SELECT * FROM main_sliders').all(),
    category_sliders: db.prepare('SELECT * FROM category_sliders').all(),
    homepage_sections: db.prepare('SELECT * FROM homepage_sections').all(),
    custom_forms: db.prepare('SELECT * FROM custom_forms').all(),
    form_fields: db.prepare('SELECT * FROM form_fields').all(),
    payment_methods: db.prepare('SELECT * FROM payment_methods').all(),
    orders: db.prepare('SELECT * FROM orders').all(),
    order_items: db.prepare('SELECT * FROM order_items').all(),
  };
  res.setHeader('Content-Disposition', `attachment; filename="explore-backup-${Date.now()}.json"`);
  res.json(backup);
});

// JSON error handler (prevents leaking stack traces)
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Server error:', err.message);
  res.status(400).json({ error: err.message || 'Unexpected server error.' });
});

// ============================================================================
// VITE / STATIC SPA ENTRYPOINT ON PORT 3000
// ============================================================================
async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`EXPLORE server running on http://0.0.0.0:${port}`);
  });
}

startServer();
