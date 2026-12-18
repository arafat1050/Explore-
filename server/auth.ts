import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { db, getAuthorizedAdminEmails } from './db.ts';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function readFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const configPath = path.resolve('firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
    if (!raw.projectId || raw.projectId === 'remixed-project-id') return null;
    return raw;
  } catch {
    return null;
  }
}

export function isFirebaseAuthConfigured(): boolean {
  return Boolean(readFirebaseConfig()?.projectId);
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  const cfg = readFirebaseConfig();
  if (!cfg?.projectId) {
    throw new Error('Firebase project configuration is not initialized.');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId: cfg.projectId });
  return getAuth(app).verifyIdToken(idToken);
}

const globalStore = globalThis as typeof globalThis & {
  __exploreSessionSecret?: string;
  __exploreOAuthStates?: Map<string, { nonceHash: string; mode: 'admin' | 'customer'; expiresAt: number }>;
  __exploreRateLimits?: Map<string, { count: number; resetAt: number }>;
};

function getSessionSecret(): string {
  const envSecret = process.env['SESSION_SECRET']?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  if (!globalStore.__exploreSessionSecret) {
    globalStore.__exploreSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalStore.__exploreSessionSecret;
}

const pendingStates = (globalStore.__exploreOAuthStates ??= new Map());
const rateLimits = (globalStore.__exploreRateLimits ??= new Map());

export const OAUTH_STATE_COOKIE = 'explore_oauth_nonce';
export const CUSTOMER_SESSION_COOKIE = 'explore_customer_session';
export const ADMIN_SESSION_COOKIE = 'explore_admin_session';

const STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function getRedirectUri(): string {
  return `${getAppUrl()}/auth/callback`;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env['GOOGLE_CLIENT_ID']?.trim() && process.env['GOOGLE_CLIENT_SECRET']?.trim(),
  );
}

export function isAllowedRequestOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // Same-origin fetch without Origin header or server-side call
  const expected = getExpectedOrigin();
  if (origin === expected) return true;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function requireSameOrigin(req: Request, res: Response, next: NextFunction): void {
  if (!isAllowedRequestOrigin(req)) {
    res.status(403).json({ error: 'Forbidden request origin.' });
    return;
  }
  next();
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  return derived.length === keyBuf.length && crypto.timingSafeEqual(derived, keyBuf);
}

export interface SessionPayload {
  sub: number;
  email: string;
  role: 'customer' | 'admin';
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

export const OAUTH_NONCE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

export function createOAuthState(mode: 'admin' | 'customer'): { state: string; nonce: string } {
  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (v.expiresAt <= now) pendingStates.delete(k);
  }
  while (pendingStates.size >= 1000) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    mode,
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): { valid: boolean; mode?: 'admin' | 'customer' } {
  if (!incomingState || !cookieNonce) return { valid: false };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { valid: false };
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return { valid: false };

  const expected = Buffer.from(entry.nonceHash, 'utf8');
  const actual = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return { valid: false };
  }
  return { valid: true, mode: entry.mode };
}

export function renderOAuthCallbackHtml(
  success: boolean,
  mode: 'admin' | 'customer',
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', mode }
    : { type: 'OAUTH_AUTH_ERROR', mode, error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const title = success ? 'Sign-In Complete' : 'Sign-In Denied';
  const msg = success
    ? 'Authentication verified. This window will close automatically.'
    : errorMessage || 'Authentication failed. You can close this window.';
  const fallbackHref = mode === 'admin' ? '/admin-access' : '/account';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>${title}</title></head>
  <body style="font-family:system-ui,sans-serif;background:#050a18;color:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <div>
      <p style="font-size:15px;opacity:0.9;">${msg.replace(/</g, '&lt;')}</p>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = ${JSON.stringify(fallbackHref)};
        }
      })();
    </script>
  </body>
</html>`;
}

export function sanitizeText(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function isSafeUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isPostimagesDirectUrl(value: string): boolean {
  if (!value) return false;
  try {
    const u = new URL(value.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    return (host === 'i.postimg.cc' || host === 'i.postimages.org') && u.pathname.length > 1;
  } catch {
    return false;
  }
}

export function isAllowedProductImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  // Disallow direct local /uploads/ for product images; allow existing seeded studio assets or Postimages direct links
  if (trimmed.startsWith('/src/assets/images/')) return true;
  return isPostimagesDirectUrl(trimmed);
}

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const record = rateLimits.get(key);
    if (!record || record.resetAt <= now) {
      rateLimits.set(key, { count: 1, resetAt: now + windowMs });
      if (rateLimits.size > 5000) {
        const first = rateLimits.keys().next().value;
        if (first) rateLimits.delete(first);
      }
      next();
      return;
    }
    if (record.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    record.count += 1;
    next();
  };
}

export interface AuthenticatedAdmin {
  id: number;
  email: string;
  name: string;
  avatar_url: string;
  role: string;
  permissions: string[];
}

export interface AuthenticatedCustomer {
  id: number;
  email: string;
  name: string;
  phone: string;
  address: string;
  avatar_url: string;
  loyalty_points: number;
  referral_code: string;
  created_at: string;
}

export function getCustomerFromRequest(req: Request): AuthenticatedCustomer | null {
  const token = req.cookies?.[CUSTOMER_SESSION_COOKIE] as string | undefined;
  const session = verifySessionToken(token);
  if (!session || session.role !== 'customer') return null;
  const row = db
    .prepare(
      'SELECT id, email, name, phone, address, avatar_url, loyalty_points, referral_code, created_at FROM customers WHERE id = ?',
    )
    .get(session.sub) as AuthenticatedCustomer | undefined;
  return row || null;
}

export function getAdminFromRequest(req: Request): AuthenticatedAdmin | null {
  const token = req.cookies?.[ADMIN_SESSION_COOKIE] as string | undefined;
  const session = verifySessionToken(token);
  if (!session || session.role !== 'admin') return null;
  const authorized = getAuthorizedAdminEmails();
  if (!authorized.includes(session.email.toLowerCase())) return null;
  const row = db
    .prepare('SELECT id, email, name, avatar_url, role, permissions_json FROM administrators WHERE email = ?')
    .get(session.email.toLowerCase()) as
    | { id: number; email: string; name: string; avatar_url: string; role: string; permissions_json: string }
    | undefined;
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatar_url: row.avatar_url,
    role: row.role,
    permissions: JSON.parse(row.permissions_json || '["all"]'),
  };
}

export function requireCustomer(req: Request, res: Response, next: NextFunction): void {
  const customer = getCustomerFromRequest(req);
  if (!customer) {
    res.status(401).json({ error: 'Please sign in to your customer account.' });
    return;
  }
  (req as Request & { customer?: AuthenticatedCustomer }).customer = customer;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const admin = getAdminFromRequest(req);
  if (!admin) {
    res.status(403).json({ error: 'Administrator authorization required.' });
    return;
  }
  (req as Request & { admin?: AuthenticatedAdmin }).admin = admin;
  next();
}

export function logAdminAction(
  adminEmail: string,
  action: string,
  targetType: string,
  targetId: string | number,
  details = '',
): void {
  db.prepare(
    'INSERT INTO admin_audit_logs (admin_email, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?)',
  ).run(adminEmail, action, targetType, String(targetId), details);
}
