import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve('data');
const UPLOADS_DIR = path.resolve('uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export const db = new Database(path.join(DATA_DIR, 'explore.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS administrators (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL DEFAULT 'Administrator',
      avatar_url TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'super_admin',
      permissions_json TEXT NOT NULL DEFAULT '["all"]',
      password_hash TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL DEFAULT '',
      google_sub TEXT NOT NULL DEFAULT '',
      loyalty_points INTEGER NOT NULL DEFAULT 0,
      referral_code TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      icon_name TEXT NOT NULL DEFAULT 'Package',
      icon_url TEXT NOT NULL DEFAULT '',
      banner_url TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      page_settings_json TEXT NOT NULL DEFAULT '{}',
      form_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subcategories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      slug TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      UNIQUE(category_id, slug)
    );

    CREATE TABLE IF NOT EXISTS custom_forms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category_id INTEGER,
      submit_label TEXT NOT NULL DEFAULT 'Submit Order',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS form_fields (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      form_id INTEGER NOT NULL REFERENCES custom_forms(id) ON DELETE CASCADE,
      field_key TEXT NOT NULL,
      label TEXT NOT NULL,
      field_type TEXT NOT NULL DEFAULT 'text',
      placeholder TEXT NOT NULL DEFAULT '',
      options_json TEXT NOT NULL DEFAULT '[]',
      validation_json TEXT NOT NULL DEFAULT '{}',
      is_required INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      subcategory_id INTEGER REFERENCES subcategories(id) ON DELETE SET NULL,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      short_desc TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      product_type TEXT NOT NULL DEFAULT 'physical',
      regular_price REAL NOT NULL DEFAULT 0,
      discount_price REAL,
      stock_qty INTEGER NOT NULL DEFAULT 100,
      stock_status TEXT NOT NULL DEFAULT 'in_stock',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_new_arrival INTEGER NOT NULL DEFAULT 0,
      is_best_seller INTEGER NOT NULL DEFAULT 0,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      sales_count INTEGER NOT NULL DEFAULT 0,
      variations_json TEXT NOT NULL DEFAULT '[]',
      specs_json TEXT NOT NULL DEFAULT '[]',
      form_id INTEGER REFERENCES custom_forms(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      is_primary INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS main_sliders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT '',
      subtitle TEXT NOT NULL DEFAULT '',
      cta_label TEXT NOT NULL DEFAULT '',
      cta_link TEXT NOT NULL DEFAULT '',
      desktop_image_url TEXT NOT NULL,
      mobile_image_url TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 5500,
      start_at TEXT,
      end_at TEXT,
      is_enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS category_sliders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL UNIQUE REFERENCES categories(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT '',
      products_per_slider INTEGER NOT NULL DEFAULT 8,
      speed_ms INTEGER NOT NULL DEFAULT 4200,
      autoplay INTEGER NOT NULL DEFAULT 1,
      ordering_mode TEXT NOT NULL DEFAULT 'featured',
      card_design TEXT NOT NULL DEFAULT 'standard',
      section_bg TEXT NOT NULL DEFAULT 'transparent',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      nav_style TEXT NOT NULL DEFAULT 'both',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS homepage_sections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      section_key TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      section_type TEXT NOT NULL,
      category_id INTEGER,
      banner_image_url TEXT NOT NULL DEFAULT '',
      banner_link TEXT NOT NULL DEFAULT '',
      config_json TEXT NOT NULL DEFAULT '{}',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      link_url TEXT NOT NULL DEFAULT '',
      placement TEXT NOT NULL DEFAULT 'homepage',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS payment_methods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      instructions TEXT NOT NULL DEFAULT '',
      account_number TEXT NOT NULL DEFAULT '',
      account_type TEXT NOT NULL DEFAULT 'Personal',
      is_cod INTEGER NOT NULL DEFAULT 0,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      api_config_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE COLLATE NOCASE,
      discount_type TEXT NOT NULL DEFAULT 'percent',
      discount_value REAL NOT NULL DEFAULT 10,
      min_order REAL NOT NULL DEFAULT 0,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      customer_phone TEXT NOT NULL,
      shipping_address TEXT NOT NULL DEFAULT '',
      order_type TEXT NOT NULL DEFAULT 'cart',
      subtotal REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      delivery_charge REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      payment_method_id INTEGER,
      payment_method_name TEXT NOT NULL DEFAULT '',
      payment_status TEXT NOT NULL DEFAULT 'pending',
      order_status TEXT NOT NULL DEFAULT 'pending',
      payment_reference TEXT NOT NULL DEFAULT '',
      customer_note TEXT NOT NULL DEFAULT '',
      admin_notes TEXT NOT NULL DEFAULT '',
      form_submission_json TEXT NOT NULL DEFAULT '{}',
      tracking_history_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER,
      product_name TEXT NOT NULL,
      product_type TEXT NOT NULL DEFAULT 'physical',
      variation TEXT NOT NULL DEFAULT '',
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0,
      custom_data_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

export function getAuthorizedAdminEmails(): string[] {
  const rows = db.prepare('SELECT email FROM administrators').all() as Array<{ email: string }>;
  const emails = new Set(rows.map((r) => r.email.toLowerCase()));
  if (process.env['ADMIN_EMAIL']) {
    for (const part of process.env['ADMIN_EMAIL'].split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) emails.add(cleaned);
    }
  }
  return Array.from(emails);
}

export function seedDatabaseIfEmpty(): void {
  const defaultAdminEmail = (process.env['ADMIN_EMAIL'] || 'mohammedarafathossain360@gmail.com')
    .split(',')[0]
    .trim()
    .toLowerCase();

  const existingAdmin = db
    .prepare('SELECT id FROM administrators WHERE email = ?')
    .get(defaultAdminEmail);
  if (!existingAdmin) {
    db.prepare(
      'INSERT INTO administrators (email, name, role, permissions_json) VALUES (?, ?, ?, ?)',
    ).run(defaultAdminEmail, 'Arafat Hossain', 'super_admin', JSON.stringify(['all']));
  }

  const catCount = (db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as { cnt: number }).cnt;
  if (catCount > 0) return;

  const insertSetting = db.prepare(
    'INSERT OR REPLACE INTO site_settings (key, value_json) VALUES (?, ?)',
  );

  insertSetting.run(
    'website',
    JSON.stringify({
      siteName: 'EXPLORE',
      tagline: 'Curated Physical Goods, Digital Licenses, Growth & Instant Top-Ups',
      logoUrl: '',
      faviconUrl: '',
      currencySymbol: '৳',
      currencyCode: 'BDT',
      deliveryFee: 80,
      freeDeliveryThreshold: 2500,
      contactEmail: 'support@explore-market.com',
      contactPhone: '+880 1700-000000',
      contactAddress: 'Gulshan Avenue, Dhaka 1212',
    }),
  );

  insertSetting.run(
    'theme',
    JSON.stringify({
      mode: 'dark',
      primaryColor: '#3b82f6',
      secondaryColor: '#6366f1',
      accentColor: '#22d3ee',
      bgColorDark: '#050a18',
      bgColorLight: '#f1f5f9',
      textColorDark: '#f8fafc',
      textColorLight: '#0f172a',
      buttonBg: '#2563eb',
      buttonText: '#ffffff',
      gradientStyle: 'radial-navy',
      backgroundImageUrl: '',
      fontDisplay: 'SolaimanLipi',
      fontBody: 'SolaimanLipi',
    }),
  );

  insertSetting.run(
    'glass',
    JSON.stringify({
      transparency: 0.56,
      blurIntensity: 20,
      borderOpacity: 0.14,
      shadowIntensity: 0.36,
      borderRadius: 18,
      cardStyle: 'frosted',
    }),
  );

  insertSetting.run(
    'animations',
    JSON.stringify({
      enabled: true,
      speedMultiplier: 1,
      pageTransitions: true,
      hoverLift: true,
      floatingElements: true,
      scrollReveal: true,
    }),
  );

  insertSetting.run(
    'navigation',
    JSON.stringify([
      { id: 'nav-home', label: 'Home', target: '/', isEnabled: true, sortOrder: 1 },
      { id: 'nav-categories', label: 'Categories', target: '#categories', isEnabled: true, sortOrder: 2 },
      { id: 'nav-products', label: 'Products', target: '/search', isEnabled: true, sortOrder: 3 },
      { id: 'nav-services', label: 'Services', target: '/category/digital-products', isEnabled: true, sortOrder: 4 },
      { id: 'nav-track', label: 'Track Order', target: '/track', isEnabled: true, sortOrder: 5 },
    ]),
  );

  insertSetting.run(
    'footer',
    JSON.stringify({
      brandDescription:
        'EXPLORE is a multi-category commerce platform uniting studio-grade physical gear, verified digital licenses, social growth, mobile recharge, and instant gaming top-ups.',
      quickLinks: [
        { label: 'All Products', target: '/search' },
        { label: 'Track Your Order', target: '/track' },
        { label: 'Customer Account', target: '/account' },
        { label: 'Digital Services', target: '/category/digital-products' },
      ],
      socialLinks: [
        { platform: 'Facebook', url: 'https://facebook.com' },
        { platform: 'Instagram', url: 'https://instagram.com' },
        { platform: 'YouTube', url: 'https://youtube.com' },
        { platform: 'Telegram', url: 'https://t.me' },
      ],
      copyrightText: '© 2026 EXPLORE Commerce. All rights reserved.',
      creditText: 'Arafat Hossain',
    }),
  );

  insertSetting.run(
    'seo',
    JSON.stringify({
      metaTitle: 'EXPLORE – Glassmorphism Multi-Category Marketplace',
      metaDescription:
        'Shop curated physical products, digital licenses, SMM services, instant mobile recharge, and Free Fire diamond top-ups on EXPLORE.',
      keywords:
        'EXPLORE marketplace, digital products, SMM panel, mobile recharge, Free Fire diamond top-up, electronics',
      ogImage: '/src/assets/images/hero_explore_flagship_1797501101930.jpg',
      robotsTxt: 'User-agent: *\nAllow: /\nDisallow: /api/admin/\nSitemap: /sitemap.xml',
    }),
  );

  // Payment methods
  const insertPayment = db.prepare(`
    INSERT INTO payment_methods (code, name, instructions, account_number, account_type, is_cod, is_enabled, sort_order, api_config_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertPayment.run(
    'cod',
    'Cash on Delivery',
    'Pay in cash upon receiving your physical parcel at your doorstep. Available nationwide.',
    '',
    'Doorstep Cash',
    1,
    1,
    1,
    '{}',
  );
  insertPayment.run(
    'bkash',
    'bKash',
    'Open bKash App -> Send Money -> Enter our Personal/Merchant number -> Enter exact total and paste your TrxID below.',
    '01700-112233',
    'Merchant / Personal',
    0,
    1,
    2,
    JSON.stringify({ gatewayMode: 'manual', apiEndpoint: '' }),
  );
  insertPayment.run(
    'nagad',
    'Nagad',
    'Open Nagad App -> Send Money -> Enter the account number -> Enter exact payable amount and enter TrxID below.',
    '01800-445566',
    'Personal',
    0,
    1,
    3,
    JSON.stringify({ gatewayMode: 'manual', apiEndpoint: '' }),
  );
  insertPayment.run(
    'rocket',
    'Rocket',
    'Dial *322# or use the Rocket App -> Send Money -> Enter account number and submit the transaction reference.',
    '01900-7788990',
    'DBBL Personal',
    0,
    1,
    4,
    JSON.stringify({ gatewayMode: 'manual', apiEndpoint: '' }),
  );
  insertPayment.run(
    'manual',
    'Manual Payment Verification',
    'Transfer via bank/card/remittance and attach your payment reference code for rapid verification by our billing desk.',
    'EXPLORE-TREASURY-01',
    'Bank / Reference',
    0,
    1,
    5,
    '{}',
  );

  // Coupons
  db.prepare(
    'INSERT INTO coupons (code, discount_type, discount_value, min_order, is_enabled) VALUES (?, ?, ?, ?, ?)',
  ).run('EXPLORE10', 'percent', 10, 500, 1);

  // 6 Initial Categories
  const catSpecs = [
    {
      slug: 'general-products',
      name: 'General Products',
      description: 'Curated audio hardware, precision timepieces, desk essentials, and everyday carry.',
      icon_name: 'ShoppingBag',
      banner_url: '/src/assets/images/cat_general_products_1797501102968.jpg',
      sort_order: 1,
    },
    {
      slug: 'digital-products',
      name: 'Digital Products',
      description: 'Verified software licenses, cloud subscriptions, creative suites, and instant activation keys.',
      icon_name: 'KeyRound',
      banner_url: '/src/assets/images/cat_digital_services_1797501103250.jpg',
      sort_order: 2,
    },
    {
      slug: 'smm-panel',
      name: 'SMM Panel',
      description: 'High-retention social media audience growth, engagement packages, and creator visibility.',
      icon_name: 'TrendingUp',
      banner_url: '/src/assets/images/cat_digital_services_1797501103250.jpg',
      sort_order: 3,
    },
    {
      slug: 'mobile-recharge',
      name: 'Mobile Recharge',
      description: 'Instant prepaid and postpaid balance top-ups across all major mobile network operators.',
      icon_name: 'Smartphone',
      banner_url: '/src/assets/images/cat_mobile_recharge_1797501101470.jpg',
      sort_order: 4,
    },
    {
      slug: 'free-fire-diamond-top-up',
      name: 'Free Fire Diamond Top-Up',
      description: 'Fast UID-based Free Fire Diamond bundles, Weekly & Monthly Memberships with zero password required.',
      icon_name: 'Gem',
      banner_url: '/src/assets/images/cat_gaming_topup_1797501102239.jpg',
      sort_order: 5,
    },
    {
      slug: 'other-services',
      name: 'Other Services',
      description: 'Bespoke web engineering, UI/UX prototyping, brand identity systems, and technical support.',
      icon_name: 'Layers',
      banner_url: '/src/assets/images/hero_digital_gaming_1797501102991.jpg',
      sort_order: 6,
    },
  ];

  const insertCat = db.prepare(`
    INSERT INTO categories (slug, name, description, icon_name, banner_url, sort_order, is_enabled, page_settings_json)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const categoryIds: Record<string, number> = {};
  for (const c of catSpecs) {
    const res = insertCat.run(
      c.slug,
      c.name,
      c.description,
      c.icon_name,
      c.banner_url,
      c.sort_order,
      JSON.stringify({
        cardColumns: 3,
        showBanner: true,
        showCategorySlider: true,
        showOrderForm: true,
      }),
    );
    categoryIds[c.slug] = Number(res.lastInsertRowid);
  }

  // Subcategories
  const insertSub = db.prepare(
    'INSERT INTO subcategories (category_id, slug, name, description, sort_order, is_enabled) VALUES (?, ?, ?, ?, ?, 1)',
  );
  const subMap: Record<string, number> = {};
  const subData: Array<[string, string, string]> = [
    ['general-products', 'audio-tech', 'Audio & Wearables'],
    ['general-products', 'workspace-gear', 'Workspace Hardware'],
    ['digital-products', 'software-keys', 'Software & OS Keys'],
    ['digital-products', 'pro-subscriptions', 'Pro Subscriptions'],
    ['smm-panel', 'instagram-tiktok', 'Instagram & TikTok'],
    ['smm-panel', 'youtube-telegram', 'YouTube & Telegram'],
    ['mobile-recharge', 'prepaid-instant', 'Prepaid Instant'],
    ['mobile-recharge', 'postpaid-bundles', 'Postpaid & Data Packs'],
    ['free-fire-diamond-top-up', 'uid-diamonds', 'UID Diamond Packs'],
    ['free-fire-diamond-top-up', 'ff-memberships', 'Memberships & Evo'],
    ['other-services', 'design-dev', 'Design & Development'],
    ['other-services', 'consulting', 'Digital Consulting'],
  ];
  subData.forEach(([catSlug, slug, name], idx) => {
    const r = insertSub.run(categoryIds[catSlug], slug, name, '', idx + 1);
    subMap[slug] = Number(r.lastInsertRowid);
  });

  // Custom Order Forms for every category (Section 7)
  const insertForm = db.prepare(
    'INSERT INTO custom_forms (name, description, category_id, submit_label, is_enabled) VALUES (?, ?, ?, ?, 1)',
  );
  const insertField = db.prepare(`
    INSERT INTO form_fields (form_id, field_key, label, field_type, placeholder, options_json, validation_json, is_required, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateCatForm = db.prepare('UPDATE categories SET form_id = ? WHERE id = ?');

  // A. General Products Form
  const gpFormId = Number(
    insertForm.run(
      'General Products Order Form',
      'Direct physical delivery order form with cash on delivery and mobile wallet support.',
      categoryIds['general-products'],
      'Place Physical Order',
    ).lastInsertRowid,
  );
  updateCatForm.run(gpFormId, categoryIds['general-products']);
  const gpFields: Array<[string, string, string, string, string[], number]> = [
    ['customer_name', 'Customer Name', 'text', 'Full recipient name', [], 1],
    ['mobile_number', 'Mobile Number', 'tel', '01XXXXXXXXX', [], 1],
    ['delivery_address', 'Delivery Address', 'textarea', 'House, street, area, city', [], 1],
    ['product_name', 'Product', 'select', 'Select a product', ['Aether ANC Studio Headphones', 'Kronos Titanium Smartwatch', 'Lumen Anodized Desk Lamp', 'Vanguard Carbon Backpack'], 1],
    ['quantity', 'Quantity', 'number', '1', [], 1],
    ['product_variation', 'Product Variation', 'select', 'Choose color / edition', ['Obsidian Black', 'Midnight Silver', 'Titanium Slate'], 1],
    ['customer_note', 'Customer Note', 'textarea', 'Delivery instructions or gift note (optional)', [], 0],
    ['payment_method', 'Payment Method', 'radio', '', ['Cash on Delivery', 'bKash', 'Nagad', 'Rocket', 'Manual Payment Verification'], 1],
  ];
  gpFields.forEach(([key, label, type, ph, opts, req], idx) =>
    insertField.run(gpFormId, key, label, type, ph, JSON.stringify(opts), '{}', req, idx + 1),
  );

  // B. Digital Products Form
  const dpFormId = Number(
    insertForm.run(
      'Digital Products Order Form',
      'Instant license & subscription delivery to your verified email or WhatsApp.',
      categoryIds['digital-products'],
      'Order Digital License',
    ).lastInsertRowid,
  );
  updateCatForm.run(dpFormId, categoryIds['digital-products']);
  const dpFields: Array<[string, string, string, string, string[], number]> = [
    ['customer_name', 'Customer Name', 'text', 'Your full name', [], 1],
    ['contact_number', 'Contact Number', 'tel', 'WhatsApp / Mobile number', [], 1],
    ['product_selection', 'Product Selection', 'select', 'Choose digital product', ['Creative Cloud All-Apps Pro', 'Windows 11 Pro Retail Key', 'Workspace Enterprise Suite', 'AI Studio Dev Pass'], 1],
    ['package_selection', 'Package Selection', 'select', 'Choose duration / tier', ['1 Month Access', '6 Months License', '12 Months Annual', 'Lifetime Retail Key'], 1],
    ['delivery_info', 'Required Delivery Information', 'text', 'Email address for license delivery (no password ever required)', [], 1],
    ['payment_method', 'Payment Method', 'radio', '', ['bKash', 'Nagad', 'Rocket', 'Manual Payment Verification'], 1],
  ];
  dpFields.forEach(([key, label, type, ph, opts, req], idx) =>
    insertField.run(dpFormId, key, label, type, ph, JSON.stringify(opts), '{}', req, idx + 1),
  );

  // C. SMM Panel Form
  const smmFormId = Number(
    insertForm.run(
      'SMM Panel Order Form',
      'Automated social growth & engagement campaigns. Only public links/usernames needed.',
      categoryIds['smm-panel'],
      'Launch SMM Campaign',
    ).lastInsertRowid,
  );
  updateCatForm.run(smmFormId, categoryIds['smm-panel']);
  const smmFields: Array<[string, string, string, string, string[], number]> = [
    ['service_selection', 'Service Selection', 'select', 'Select service', ['High-Retention Followers', 'Organic Post Reach & Likes', '4K Video Views Boost', 'Channel Subscribers Pack'], 1],
    ['platform', 'Social Media Platform', 'select', 'Select platform', ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'Telegram', 'X (Twitter)'], 1],
    ['package', 'Package', 'select', 'Select tier', ['Starter (1,000)', 'Growth (5,000)', 'Authority (10,000)', 'Viral Scale (25,000)'], 1],
    ['target_url', 'Target URL or Username', 'url', 'https://instagram.com/yourhandle or @username', [], 1],
    ['quantity', 'Quantity', 'number', '1000', [], 1],
    ['additional_instructions', 'Additional Instructions', 'textarea', 'Drip-feed timing or campaign notes (optional)', [], 0],
    ['payment_method', 'Payment Method', 'radio', '', ['bKash', 'Nagad', 'Rocket', 'Manual Payment Verification'], 1],
  ];
  smmFields.forEach(([key, label, type, ph, opts, req], idx) =>
    insertField.run(smmFormId, key, label, type, ph, JSON.stringify(opts), '{}', req, idx + 1),
  );

  // D. Mobile Recharge Form
  const mrFormId = Number(
    insertForm.run(
      'Mobile Recharge Order Form',
      'Fast Prepaid & Postpaid mobile top-ups across all Bangladesh carriers.',
      categoryIds['mobile-recharge'],
      'Send Instant Recharge',
    ).lastInsertRowid,
  );
  updateCatForm.run(mrFormId, categoryIds['mobile-recharge']);
  const mrFields: Array<[string, string, string, string, string[], number]> = [
    ['mobile_operator', 'Mobile Operator', 'select', 'Select carrier', ['Grameenphone', 'Robi', 'Banglalink', 'Airtel', 'Teletalk', 'Skitto'], 1],
    ['mobile_number', 'Mobile Number', 'tel', '01XXXXXXXXX', [], 1],
    ['recharge_amount', 'Recharge Amount', 'number', 'Amount (e.g. 50, 100, 500)', [], 1],
    ['recharge_type', 'Recharge Type', 'radio', '', ['Prepaid', 'Postpaid'], 1],
    ['payment_method', 'Payment Method', 'radio', '', ['bKash', 'Nagad', 'Rocket', 'Manual Payment Verification'], 1],
  ];
  mrFields.forEach(([key, label, type, ph, opts, req], idx) =>
    insertField.run(mrFormId, key, label, type, ph, JSON.stringify(opts), '{}', req, idx + 1),
  );

  // E. Free Fire Diamond Top-Up Form (NO passwords or OTPs ever requested)
  const ffFormId = Number(
    insertForm.run(
      'Free Fire Diamond Top-Up Form',
      'Safe UID-only top-up. Never share your password or OTP with anyone.',
      categoryIds['free-fire-diamond-top-up'],
      'Top-Up Diamonds Now',
    ).lastInsertRowid,
  );
  updateCatForm.run(ffFormId, categoryIds['free-fire-diamond-top-up']);
  const ffFields: Array<[string, string, string, string, string[], number]> = [
    ['player_id', 'Player ID (UID)', 'text', 'Enter numeric Free Fire UID (e.g. 2489104521)', [], 1],
    ['server_id', 'Server ID (if required)', 'select', 'Select region/server', ['BD Server', 'Singapore / SEA', 'India', 'Global / Other'], 0],
    ['diamond_package', 'Diamond Package', 'select', 'Select diamond pack', ['115 Diamonds', '240 Diamonds', '610 Diamonds', '1240 Diamonds', '2530 Diamonds', 'Weekly Membership', 'Monthly Membership'], 1],
    ['contact_number', 'Contact Number', 'tel', 'WhatsApp / Mobile for confirmation', [], 1],
    ['payment_method', 'Payment Method', 'radio', '', ['bKash', 'Nagad', 'Rocket', 'Manual Payment Verification'], 1],
  ];
  ffFields.forEach(([key, label, type, ph, opts, req], idx) =>
    insertField.run(ffFormId, key, label, type, ph, JSON.stringify(opts), '{}', req, idx + 1),
  );

  // F. Other Services Form
  const osFormId = Number(
    insertForm.run(
      'Custom Services Brief Form',
      'Book design, software engineering, or custom technical solutions.',
      categoryIds['other-services'],
      'Submit Service Request',
    ).lastInsertRowid,
  );
  updateCatForm.run(osFormId, categoryIds['other-services']);
  const osFields: Array<[string, string, string, string, string[], number]> = [
    ['service_type', 'Service Package', 'select', 'Select service', ['Custom Web Platform', 'Glassmorphism UI/UX Redesign', 'Brand Identity & Logo System', 'Automation & API Integration'], 1],
    ['customer_name', 'Your Name', 'text', 'Full name or organization', [], 1],
    ['contact_number', 'Contact Number / Email', 'text', 'Mobile or email address', [], 1],
    ['project_brief', 'Project Brief', 'textarea', 'Describe your goals, timeline, and deliverables', [], 1],
    ['payment_method', 'Payment Method', 'radio', '', ['bKash', 'Nagad', 'Rocket', 'Manual Payment Verification'], 1],
  ];
  osFields.forEach(([key, label, type, ph, opts, req], idx) =>
    insertField.run(osFormId, key, label, type, ph, JSON.stringify(opts), '{}', req, idx + 1),
  );

  // Products across all 6 categories
  const insertProduct = db.prepare(`
    INSERT INTO products (
      category_id, subcategory_id, slug, name, short_desc, description,
      product_type, regular_price, discount_price, stock_qty, stock_status,
      is_featured, is_new_arrival, is_best_seller, is_enabled, sort_order, sales_count,
      variations_json, specs_json, form_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
  `);
  const insertProdImg = db.prepare(
    'INSERT INTO product_images (product_id, image_url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, 1, 1)',
  );

  const productsSeed = [
    // 1. General Products
    {
      cat: 'general-products',
      sub: 'audio-tech',
      slug: 'aether-anc-studio-headphones',
      name: 'Aether ANC Studio Headphones',
      short_desc: '48dB adaptive noise cancellation with titanium acoustic drivers and 55-hour battery.',
      description: 'Engineered with custom 40mm beryllium-coated diaphragms, plush memory-protein ear cushions, and lossless USB-C audio.',
      type: 'physical',
      reg: 8900,
      disc: 7490,
      stock: 34,
      status: 'in_stock',
      feat: 1,
      newArr: 1,
      best: 1,
      sales: 184,
      img: '/src/assets/images/hero_explore_flagship_1797501101930.jpg',
      vars: [{ name: 'Finish', options: ['Obsidian Black', 'Midnight Silver'] }],
      specs: [{ label: 'Battery', value: '55 Hours' }, { label: 'Bluetooth', value: 'v5.4 Multipoint' }, { label: 'Weight', value: '248g' }],
      formId: gpFormId,
    },
    {
      cat: 'general-products',
      sub: 'audio-tech',
      slug: 'kronos-titanium-smartwatch',
      name: 'Kronos Titanium Smartwatch',
      short_desc: 'Sapphire AMOLED display, aerospace Grade-5 titanium chassis, dual-band GPS.',
      description: 'Built for precision and durability with 14-day battery autonomy, 5ATM water resistance, and continuous biometric telemetry.',
      type: 'physical',
      reg: 12500,
      disc: 10800,
      stock: 22,
      status: 'in_stock',
      feat: 1,
      newArr: 1,
      best: 0,
      sales: 112,
      img: '/src/assets/images/cat_general_products_1797501102968.jpg',
      vars: [{ name: 'Band Size', options: ['42mm Slate', '46mm Titanium'] }],
      specs: [{ label: 'Case', value: 'Grade-5 Titanium' }, { label: 'Display', value: '1.47" Sapphire AMOLED' }],
      formId: gpFormId,
    },
    {
      cat: 'general-products',
      sub: 'workspace-gear',
      slug: 'lumen-architectural-desk-lamp',
      name: 'Lumen Anodized Desk Lamp',
      short_desc: 'CRI 97+ glare-free architectural task lighting with stepless touch dimming.',
      description: 'Precision CNC-machined matte aluminum arm with counterbalanced joints and circadian warm-to-daylight spectrum tuning.',
      type: 'physical',
      reg: 4200,
      disc: 3650,
      stock: 48,
      status: 'in_stock',
      feat: 0,
      newArr: 1,
      best: 1,
      sales: 205,
      img: '/src/assets/images/cat_general_products_1797501102968.jpg',
      vars: [{ name: 'Color', options: ['Matte Black', 'Space Gray'] }],
      specs: [{ label: 'Color Accuracy', value: 'CRI 97+' }, { label: 'Color Temp', value: '2700K - 6000K' }],
      formId: gpFormId,
    },
    {
      cat: 'general-products',
      sub: 'workspace-gear',
      slug: 'monolith-mechanical-keyboard',
      name: 'Monolith 75% Gasket Keyboard',
      short_desc: 'CNC aluminum wireless mechanical keyboard with hot-swap tactile switches.',
      description: 'Tri-mode low-latency connectivity, silicone acoustic dampening, and PBT double-shot keycaps.',
      type: 'physical',
      reg: 6800,
      disc: 5950,
      stock: 19,
      status: 'low_stock',
      feat: 1,
      newArr: 0,
      best: 1,
      sales: 146,
      img: '/src/assets/images/hero_explore_flagship_1797501101930.jpg',
      vars: [{ name: 'Switch', options: ['Linear Cream', 'Tactile Ocean'] }],
      specs: [{ label: 'Layout', value: '75% Compact' }, { label: 'Battery', value: '4000mAh' }],
      formId: gpFormId,
    },

    // 2. Digital Products
    {
      cat: 'digital-products',
      sub: 'pro-subscriptions',
      slug: 'creative-cloud-all-apps-annual',
      name: 'Creative Suite Pro — 1 Year',
      short_desc: 'Full creative cloud access activated directly on your personal email address.',
      description: 'Genuine enterprise-grade annual seat with 100GB cloud storage, multi-device sync, and priority support.',
      type: 'digital',
      reg: 4500,
      disc: 3200,
      stock: 999,
      status: 'instant',
      feat: 1,
      newArr: 1,
      best: 1,
      sales: 420,
      img: '/src/assets/images/cat_digital_services_1797501103250.jpg',
      vars: [{ name: 'Duration', options: ['6 Months', '12 Months'] }],
      specs: [{ label: 'Delivery', value: '15-30 Mins' }, { label: 'Activation', value: 'Own Email' }],
      formId: dpFormId,
    },
    {
      cat: 'digital-products',
      sub: 'software-keys',
      slug: 'windows-11-pro-retail-key',
      name: 'Windows 11 Pro Retail Key',
      short_desc: 'Official lifetime retail activation key with instant digital delivery.',
      description: 'Supports clean installations and upgrades from Home to Pro, transferable across hardware rebuilds.',
      type: 'digital',
      reg: 1600,
      disc: 990,
      stock: 999,
      status: 'instant',
      feat: 1,
      newArr: 0,
      best: 1,
      sales: 510,
      img: '/src/assets/images/cat_digital_services_1797501103250.jpg',
      vars: [{ name: 'Edition', options: ['1 PC Retail', '3 PC Family'] }],
      specs: [{ label: 'Validity', value: 'Lifetime' }, { label: 'Type', value: 'Official Retail' }],
      formId: dpFormId,
    },
    {
      cat: 'digital-products',
      sub: 'pro-subscriptions',
      slug: 'notion-plus-workspace-pro',
      name: 'Workspace AI & Docs Pro',
      short_desc: 'Unlimited blocks, team collaboration, and integrated document intelligence.',
      description: 'Delivered as a clean upgrade voucher or workspace seat with zero password sharing.',
      type: 'digital',
      reg: 2400,
      disc: 1750,
      stock: 999,
      status: 'instant',
      feat: 0,
      newArr: 1,
      best: 0,
      sales: 138,
      img: '/src/assets/images/hero_digital_gaming_1797501102991.jpg',
      vars: [{ name: 'Plan', options: ['6 Months', '12 Months'] }],
      specs: [{ label: 'Seats', value: 'Individual / Team' }, { label: 'Delivery', value: 'Instant Code' }],
      formId: dpFormId,
    },
    {
      cat: 'digital-products',
      sub: 'software-keys',
      slug: 'office-365-family-cloud',
      name: 'Office 365 + 1TB Cloud Storage',
      short_desc: 'Official annual productivity suite with 1TB encrypted OneDrive storage.',
      description: 'Works seamlessly on Windows, macOS, iOS, and Android across up to 5 devices.',
      type: 'digital',
      reg: 2200,
      disc: 1490,
      stock: 999,
      status: 'instant',
      feat: 0,
      newArr: 0,
      best: 1,
      sales: 290,
      img: '/src/assets/images/cat_digital_services_1797501103250.jpg',
      vars: [{ name: 'Tier', options: ['Personal 1TB', 'Family 6TB'] }],
      specs: [{ label: 'Devices', value: 'Up to 5 Devices' }, { label: 'Storage', value: '1TB Cloud' }],
      formId: dpFormId,
    },

    // 3. SMM Panel
    {
      cat: 'smm-panel',
      sub: 'instagram-tiktok',
      slug: 'instagram-authority-followers-5k',
      name: 'Instagram Authority Growth (5K)',
      short_desc: 'Gradual high-retention profile followers with 60-day refill protection.',
      description: 'Safe organic pacing requiring only your public profile URL. No login or password ever needed.',
      type: 'digital',
      reg: 1500,
      disc: 1150,
      stock: 999,
      status: 'instant',
      feat: 1,
      newArr: 1,
      best: 1,
      sales: 340,
      img: '/src/assets/images/cat_digital_services_1797501103250.jpg',
      vars: [{ name: 'Volume', options: ['1,000', '5,000', '10,000'] }],
      specs: [{ label: 'Start Time', value: '0-2 Hours' }, { label: 'Refill', value: '60 Days Guarantee' }],
      formId: smmFormId,
    },
    {
      cat: 'smm-panel',
      sub: 'instagram-tiktok',
      slug: 'tiktok-reels-viral-reach',
      name: 'TikTok Reels Reach & Views (25K)',
      short_desc: 'High-speed discovery views and engagement signals for short-form creators.',
      description: 'Accelerate algorithmic momentum on newly published TikTok videos or Instagram Reels.',
      type: 'digital',
      reg: 900,
      disc: 650,
      stock: 999,
      status: 'instant',
      feat: 1,
      newArr: 1,
      best: 0,
      sales: 265,
      img: '/src/assets/images/hero_digital_gaming_1797501102991.jpg',
      vars: [{ name: 'Package', options: ['10,000 Views', '25,000 Views', '100,000 Views'] }],
      specs: [{ label: 'Speed', value: 'Up to 50K/day' }, { label: 'Access', value: 'Public Link Only' }],
      formId: smmFormId,
    },
    {
      cat: 'smm-panel',
      sub: 'youtube-telegram',
      slug: 'youtube-4k-watch-hours-pack',
      name: 'YouTube Monetization Watch Boost',
      short_desc: 'Long-retention views designed for channel growth and watch-time milestones.',
      description: 'Geo-balanced high-retention playback delivered steadily over 7 to 14 days.',
      type: 'digital',
      reg: 4200,
      disc: 3490,
      stock: 999,
      status: 'instant',
      feat: 0,
      newArr: 0,
      best: 1,
      sales: 128,
      img: '/src/assets/images/cat_digital_services_1797501103250.jpg',
      vars: [{ name: 'Hours', options: ['1,000 Hours', '4,000 Hours'] }],
      specs: [{ label: 'Retention', value: 'High Retention' }, { label: 'Support', value: '30-Day Refill' }],
      formId: smmFormId,
    },
    {
      cat: 'smm-panel',
      sub: 'youtube-telegram',
      slug: 'telegram-channel-members-pack',
      name: 'Telegram Channel Members (3K)',
      short_desc: 'Clean non-drop channel subscribers to establish immediate community credibility.',
      description: 'Fast activation for public channels and groups with zero admin permissions required.',
      type: 'digital',
      reg: 1300,
      disc: 950,
      stock: 999,
      status: 'instant',
      feat: 0,
      newArr: 1,
      best: 0,
      sales: 155,
      img: '/src/assets/images/hero_digital_gaming_1797501102991.jpg',
      vars: [{ name: 'Members', options: ['1,000', '3,000', '10,000'] }],
      specs: [{ label: 'Drop Rate', value: 'Low (<3%)' }, { label: 'Start', value: 'Under 1 Hour' }],
      formId: smmFormId,
    },

    // 4. Mobile Recharge
    {
      cat: 'mobile-recharge',
      sub: 'prepaid-instant',
      slug: 'gp-instant-recharge-bundle',
      name: 'Grameenphone Instant Top-Up',
      short_desc: 'Zero-fee instant Prepaid & Postpaid balance recharge with SMS confirmation.',
      description: 'Automated 24/7 carrier recharge for Grameenphone and Skitto numbers.',
      type: 'digital',
      reg: 500,
      disc: 490,
      stock: 999,
      status: 'instant',
      feat: 1,
      newArr: 0,
      best: 1,
      sales: 610,
      img: '/src/assets/images/cat_mobile_recharge_1797501101470.jpg',
      vars: [{ name: 'Denomination', options: ['৳100', '৳200', '৳500', '৳1000'] }],
      specs: [{ label: 'Operator', value: 'Grameenphone' }, { label: 'Speed', value: 'Instant (<30s)' }],
      formId: mrFormId,
    },
    {
      cat: 'mobile-recharge',
      sub: 'prepaid-instant',
      slug: 'robi-airtel-super-recharge',
      name: 'Robi & Airtel Super Recharge',
      short_desc: 'Instant Robi & Airtel balance refill and exclusive monthly combo packs.',
      description: 'Supports both regular main balance and special internet + minute combo offers.',
      type: 'digital',
      reg: 500,
      disc: 485,
      stock: 999,
      status: 'instant',
      feat: 1,
      newArr: 1,
      best: 1,
      sales: 495,
      img: '/src/assets/images/cat_mobile_recharge_1797501101470.jpg',
      vars: [{ name: 'Denomination', options: ['৳100', '৳300', '৳500', '৳1000'] }],
      specs: [{ label: 'Operator', value: 'Robi / Airtel' }, { label: 'Type', value: 'Prepaid & Postpaid' }],
      formId: mrFormId,
    },
    {
      cat: 'mobile-recharge',
      sub: 'postpaid-bundles',
      slug: 'banglalink-data-voice-pack',
      name: 'Banglalink 30GB + 500 Min Pack',
      short_desc: '30-day high-speed 4G data and all-network voice bundle activated directly.',
      description: 'Enjoy nationwide 4G coverage with seamless instant activation on any active Banglalink SIM.',
      type: 'digital',
      reg: 599,
      disc: 549,
      stock: 999,
      status: 'instant',
      feat: 0,
      newArr: 1,
      best: 0,
      sales: 224,
      img: '/src/assets/images/cat_mobile_recharge_1797501101470.jpg',
      vars: [{ name: 'Validity', options: ['7 Days', '30 Days'] }],
      specs: [{ label: 'Operator', value: 'Banglalink' }, { label: 'Quota', value: '30GB + 500 Min' }],
      formId: mrFormId,
    },
    {
      cat: 'mobile-recharge',
      sub: 'postpaid-bundles',
      slug: 'teletalk-campus-data-topup',
      name: 'Teletalk Express Balance & Data',
      short_desc: 'Reliable Teletalk prepaid & corporate postpaid top-up with instant receipt.',
      description: 'Fast automated processing for all Teletalk SIM cards nationwide.',
      type: 'digital',
      reg: 300,
      disc: 295,
      stock: 999,
      status: 'instant',
      feat: 0,
      newArr: 0,
      best: 0,
      sales: 142,
      img: '/src/assets/images/cat_mobile_recharge_1797501101470.jpg',
      vars: [{ name: 'Amount', options: ['৳100', '৳300', '৳500'] }],
      specs: [{ label: 'Operator', value: 'Teletalk' }, { label: 'Processing', value: 'Instant' }],
      formId: mrFormId,
    },

    // 5. Free Fire Diamond Top-Up
    {
      cat: 'free-fire-diamond-top-up',
      sub: 'uid-diamonds',
      slug: 'ff-115-diamonds-uid',
      name: '115 Diamonds — UID Top-Up',
      short_desc: 'Instant Free Fire UID diamond delivery with zero password required.',
      description: 'Enter your numeric Player UID and receive 115 Diamonds directly in-game within seconds.',
      type: 'digital',
      reg: 95,
      disc: 85,
      stock: 999,
      status: 'instant',
      feat: 1,
      newArr: 0,
      best: 1,
      sales: 890,
      img: '/src/assets/images/cat_gaming_topup_1797501102239.jpg',
      vars: [{ name: 'Server', options: ['BD Server', 'Global'] }],
      specs: [{ label: 'Method', value: 'Player UID Only' }, { label: 'Delivery', value: '1-3 Minutes' }],
      formId: ffFormId,
    },
    {
      cat: 'free-fire-diamond-top-up',
      sub: 'uid-diamonds',
      slug: 'ff-610-diamonds-uid',
      name: '610 Diamonds — Elite Bundle',
      short_desc: 'Most popular UID diamond pack for Booyah Pass and weapon skins.',
      description: 'Safe, official channel UID top-up. Never share passwords or OTPs.',
      type: 'digital',
      reg: 460,
      disc: 415,
      stock: 999,
      status: 'instant',
      feat: 1,
      newArr: 1,
      best: 1,
      sales: 735,
      img: '/src/assets/images/cat_gaming_topup_1797501102239.jpg',
      vars: [{ name: 'Server', options: ['BD Server', 'SEA / Singapore'] }],
      specs: [{ label: 'Method', value: 'UID Direct' }, { label: 'Bonus', value: 'Top-Up Event Eligible' }],
      formId: ffFormId,
    },
    {
      cat: 'free-fire-diamond-top-up',
      sub: 'uid-diamonds',
      slug: 'ff-1240-diamonds-uid',
      name: '1240 Diamonds — Pro Vault',
      short_desc: 'High-value Free Fire diamond pack with rapid verified fulfillment.',
      description: 'Ideal for Evo gun upgrades and exclusive seasonal incubator events.',
      type: 'digital',
      reg: 920,
      disc: 830,
      stock: 999,
      status: 'instant',
      feat: 1,
      newArr: 1,
      best: 0,
      sales: 412,
      img: '/src/assets/images/hero_digital_gaming_1797501102991.jpg',
      vars: [{ name: 'Server', options: ['BD Server', 'India / Global'] }],
      specs: [{ label: 'Method', value: 'Player UID' }, { label: 'Security', value: '100% Passwordless' }],
      formId: ffFormId,
    },
    {
      cat: 'free-fire-diamond-top-up',
      sub: 'ff-memberships',
      slug: 'ff-weekly-monthly-membership',
      name: 'Weekly & Monthly Membership',
      short_desc: 'Daily diamond drops plus VIP privilege badge via Player UID.',
      description: 'Choose Weekly (450 total diamonds) or Monthly (2600 total diamonds) membership activation.',
      type: 'digital',
      reg: 820,
      disc: 760,
      stock: 999,
      status: 'instant',
      feat: 0,
      newArr: 0,
      best: 1,
      sales: 520,
      img: '/src/assets/images/cat_gaming_topup_1797501102239.jpg',
      vars: [{ name: 'Membership', options: ['Weekly Pass', 'Monthly VIP'] }],
      specs: [{ label: 'Type', value: 'UID Membership' }, { label: 'Delivery', value: 'Under 5 Mins' }],
      formId: ffFormId,
    },

    // 6. Other Services
    {
      cat: 'other-services',
      sub: 'design-dev',
      slug: 'bespoke-glassmorphism-web-design',
      name: 'Glassmorphism Web UI/UX Package',
      short_desc: 'Custom responsive frontend architecture and component design system.',
      description: 'End-to-end design and React implementation tailored for startups, SaaS platforms, and luxury brands.',
      type: 'digital',
      reg: 18000,
      disc: 14500,
      stock: 20,
      status: 'in_stock',
      feat: 1,
      newArr: 1,
      best: 0,
      sales: 42,
      img: '/src/assets/images/hero_explore_flagship_1797501101930.jpg',
      vars: [{ name: 'Scope', options: ['Landing Page', 'Full Multi-Page App'] }],
      specs: [{ label: 'Turnaround', value: '5-7 Business Days' }, { label: 'Revisions', value: 'Unlimited' }],
      formId: osFormId,
    },
    {
      cat: 'other-services',
      sub: 'design-dev',
      slug: 'brand-identity-motion-kit',
      name: 'Brand Identity & Logo System',
      short_desc: 'Minimalist geometric logomark, typography rules, and social media kit.',
      description: 'Deliverables include vector SVGs, dark/light color systems, and comprehensive brand guidelines.',
      type: 'digital',
      reg: 7500,
      disc: 5900,
      stock: 30,
      status: 'in_stock',
      feat: 0,
      newArr: 1,
      best: 0,
      sales: 67,
      img: '/src/assets/images/cat_digital_services_1797501103250.jpg',
      vars: [{ name: 'Tier', options: ['Essential Kit', 'Full Brand Book'] }],
      specs: [{ label: 'Formats', value: 'SVG, EPS, Figma' }, { label: 'Delivery', value: '3 Days' }],
      formId: osFormId,
    },
    {
      cat: 'other-services',
      sub: 'consulting',
      slug: 'ecommerce-automation-api-setup',
      name: 'E-Commerce Payment & API Setup',
      short_desc: 'Integrate automated webhook fulfillment, bKash/Nagad checkout, and analytics.',
      description: 'Turnkey technical consulting to connect external APIs, webhooks, and custom order workflows.',
      type: 'digital',
      reg: 9500,
      disc: 7900,
      stock: 15,
      status: 'in_stock',
      feat: 1,
      newArr: 0,
      best: 1,
      sales: 54,
      img: '/src/assets/images/hero_digital_gaming_1797501102991.jpg',
      vars: [{ name: 'Integration', options: ['Payment Gateway', 'SMM / Top-Up API'] }],
      specs: [{ label: 'Support', value: '30 Days Included' }, { label: 'Security', value: 'Verified Signed Webhooks' }],
      formId: osFormId,
    },
  ];

  productsSeed.forEach((p, idx) => {
    const res = insertProduct.run(
      categoryIds[p.cat],
      subMap[p.sub] ?? null,
      p.slug,
      p.name,
      p.short_desc,
      p.description,
      p.type,
      p.reg,
      p.disc,
      p.stock,
      p.status,
      p.feat,
      p.newArr,
      p.best,
      idx + 1,
      p.sales,
      JSON.stringify(p.vars),
      JSON.stringify(p.specs),
      p.formId,
    );
    insertProdImg.run(Number(res.lastInsertRowid), p.img, p.name);
  });

  // Main Hero Slides (independent of categories)
  const insertSlide = db.prepare(`
    INSERT INTO main_sliders (title, subtitle, cta_label, cta_link, desktop_image_url, mobile_image_url, sort_order, duration_ms, is_enabled)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  insertSlide.run(
    'Precision Hardware & Digital Commerce',
    'Discover studio-grade physical gear, verified software licenses, and instant gaming top-ups crafted inside a seamless frosted storefront.',
    'Explore Flagship Gear',
    '/category/general-products',
    '/src/assets/images/hero_explore_flagship_1797501101930.jpg',
    '/src/assets/images/hero_explore_flagship_1797501101930.jpg',
    1,
    6000,
  );
  insertSlide.run(
    'Instant Diamonds, Digital Keys & Growth',
    'Zero-password Free Fire UID top-ups, instant mobile recharges, and verified digital subscriptions delivered around the clock.',
    'Top-Up & Digital Services',
    '/category/free-fire-diamond-top-up',
    '/src/assets/images/hero_digital_gaming_1797501102991.jpg',
    '/src/assets/images/hero_digital_gaming_1797501102991.jpg',
    2,
    6000,
  );

  // Category Sliders (independent settings per category)
  const insertCatSlider = db.prepare(`
    INSERT INTO category_sliders (category_id, title, products_per_slider, speed_ms, autoplay, ordering_mode, card_design, section_bg, is_enabled, nav_style, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'both', ?)
  `);
  catSpecs.forEach((c, idx) => {
    insertCatSlider.run(
      categoryIds[c.slug],
      c.name,
      8,
      4500,
      1,
      idx % 2 === 0 ? 'featured' : 'best_selling',
      'standard',
      'transparent',
      idx + 1,
    );
  });

  // Homepage Sections (dynamically manageable & reorderable)
  const insertSection = db.prepare(`
    INSERT INTO homepage_sections (section_key, title, subtitle, section_type, banner_image_url, banner_link, config_json, sort_order, is_enabled)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  insertSection.run(
    'main_hero',
    'Main Promotional Showcase',
    '',
    'hero_slider',
    '',
    '',
    '{}',
    1,
  );
  insertSection.run(
    'featured_products',
    'Featured Highlights',
    'Hand-picked flagship hardware, digital memberships, and top-up bundles.',
    'featured_products',
    '',
    '/search?sort=featured',
    JSON.stringify({ limit: 4 }),
    2,
  );
  insertSection.run(
    'category_sliders',
    'Shop By Category',
    'Dedicated carousels with direct order forms for every marketplace vertical.',
    'category_sliders',
    '',
    '',
    '{}',
    3,
  );
  insertSection.run(
    'special_offers',
    'Special Offers & Bundles',
    'Limited-time markdowns across hardware and digital packages.',
    'special_offers',
    '',
    '/search?sort=featured',
    JSON.stringify({ limit: 4 }),
    4,
  );
  insertSection.run(
    'promo_banner_1',
    'Instant Digital Fulfillment & Verified Manual Checkout',
    'Pay securely via Cash on Delivery, bKash, Nagad, or Rocket with real-time order tracking.',
    'promo_banner',
    '/src/assets/images/cat_mobile_recharge_1797501101470.jpg',
    '/track',
    '{}',
    5,
  );

  // Promotional Banners
  db.prepare(
    'INSERT INTO banners (title, subtitle, image_url, link_url, placement, is_enabled, sort_order) VALUES (?, ?, ?, ?, ?, 1, 1)',
  ).run(
    'Use Code EXPLORE10 for 10% Off Orders Over ৳500',
    'Applies automatically in your shopping bag across physical and digital items.',
    '/src/assets/images/hero_digital_gaming_1797501102991.jpg',
    '/search',
    'homepage',
  );
}
