'use strict';
/**
 * Central config. Lahat ng mababago (presyo, produkto, email, sale window)
 * ay nandito para isang lugar lang ang i-edit.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const root = path.join(__dirname, '..');

/* ============ PRODUKTO ============ */
const PRODUCTS = {
  'skill-package': {
    id: 'skill-package',
    name: 'SKILL NA BINTA KO — Standard',
    subtitle: 'Standard cartoon animation kit para kay Claude',
    subtitle_en: 'Standard cartoon animation kit for Claude',
    regular: 150,
    sale: 100,
    deliveryNote: 'Standard Kit file via email',
    deliveryNote_en: 'Standard Kit file via email',
    features: [
      '9 na hakbang lang — sundin ang tutorial sa itaas',
      'Claude ang gagawa ng buong cartoon: 3D world, camera, lip-sync, tunog',
      'Script + voice over lang ang ibibigay mo',
      'Lifetime access sa skill file mo'
    ],
    features_en: [
      'Just 9 steps — follow the tutorial above',
      'Claude builds the whole cartoon: 3D world, camera, lip-sync, sound',
      'You only bring the script + voice over',
      'Lifetime access to your skill file'
    ]
  },
  'stickman-3d': {
    id: 'stickman-3d',
    name: 'SKILL NA BINTA KO — Premium',
    subtitle: 'Premium quality animation kit para kay Claude',
    subtitle_en: 'Premium quality animation kit for Claude',
    regular: 359,
    sale: null,           // walang sale — fixed price
    deliveryNote: 'Premium Kit file + templates via email',
    deliveryNote_en: 'Premium Kit file + templates via email',
    badge: 'NEW',
    features: [
      'Premium quality 3D stickman animation',
      'Mas malinis na render at mas smooth na camera movement',
      'Kasama ang template pack at ready-made prompts',
      'Priority support kung may tanong ka',
      'Lifetime access + libreng updates'
    ],
    features_en: [
      'Premium quality 3D stickman animation',
      'Cleaner renders and smoother camera movement',
      'Includes the template pack and ready-made prompts',
      'Priority support if you have questions',
      'Lifetime access + free updates'
    ]
  }
};

/* ============ MEGA SALE (Philippines time, UTC+8) ============ */
const SALE = {
  enabled: true,
  /* alwaysOn: true  -> ₱100 lagi ang presyo, WALANG countdown (walang fake timer)
     alwaysOn: false -> araw-araw na 10-oras promo lang (tingnan ang openHour/lengthHours)
     Gusto mong 10-oras na promo?  alwaysOn: false, openHour: 8, lengthHours: 10 */
  alwaysOn: String(process.env.SALE_ALWAYS_ON || 'true') === 'true',
  openHour: Number(process.env.SALE_OPEN_HOUR || 8),
  lengthHours: Number(process.env.SALE_LENGTH_HOURS || 10)
};

/* ============ STORE ============ */
const STORE = {
  email: process.env.STORE_EMAIL || 'clipscarl43@gmail.com',
  gcashNumber: '0981 352 0736',
  gcashName: 'CA*L ST***N M.',
  brand: 'Carl Skill Sale'
};

/* ============ SERVER ============ */
const SERVER = {
  port: Number(process.env.PORT || 3000),
  adminToken: process.env.ADMIN_TOKEN || 'carl-admin-2026',
  baseUrl: process.env.BASE_URL || ''
};

/* ============ EMAIL ============ */
const MAIL = {
  // 'log' = walang email na ipapadala, isusulat lang sa data/outbox/ (dev mode)
  // 'smtp' = totoong pagpapadala via SMTP (Gmail app password, etc.)
  mode: process.env.MAIL_MODE || 'log',
  from: process.env.MAIL_FROM || `Carl Skill Sale <${STORE.email}>`,
  smtp: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 465),
    secure: String(process.env.SMTP_SECURE || 'true') === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || ''
  },
  /* HTTPS email API — hindi kayang harangan ng Railway (walang SMTP port) */
  brevoApiKey: process.env.BREVO_API_KEY || '',
  brevoSender: process.env.BREVO_SENDER || process.env.STORE_EMAIL || ''
};

/* ============ GCASH AUTO-VERIFY (PayMongo) ============ */
const PAYMONGO = {
  // Kapag naka-set ang secret key at naka-ON, makakagawa ng totoong
  // GCash checkout link at automatic na ma-aapprove ang order via webhook.
  enabled: String(process.env.PAYMONGO_ENABLED || 'false') === 'true',
  secretKey: process.env.PAYMONGO_SECRET_KEY || '',
  webhookSecret: process.env.PAYMONGO_WEBHOOK_SECRET || '',
  apiBase: 'https://api.paymongo.com/v1'
};


const PATHS = {
  root,
  data: path.join(root, 'data'),
  orders: path.join(root, 'data', 'orders.json'),
  uploads: path.join(root, 'data', 'uploads'),
  outbox: path.join(root, 'data', 'outbox'),
  files: path.join(root, 'files'),
  public: path.join(root, 'public')
};

module.exports = { PRODUCTS, SALE, STORE, SERVER, MAIL, PAYMONGO, PATHS };
