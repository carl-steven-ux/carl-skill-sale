'use strict';
/**
 * CARL SKILL SALE — backend
 * =========================
 * Public API:
 *   GET  /api/sale            -> live/closed ba ang mega sale + presyo
 *   GET  /api/products        -> listahan ng produkto
 *   POST /api/orders          -> gumawa ng order (multipart: receipt file + fields)
 *   GET  /api/orders/:id      -> status ng order (para sa customer)
 *   POST /api/orders/:id/checkout -> GCash checkout link (kung naka-setup ang gateway)
 *   POST /api/webhooks/paymongo   -> AUTO-APPROVE via gateway
 *
 * Admin (X-Admin-Token header o ?token=):
 *   POST /admin/login         -> login, ibabalik ang token
 *   GET  /admin               -> dashboard (HTML)
 *   GET  /api/admin/orders    -> lahat ng order
 *   GET  /api/admin/stats     -> bilang + revenue
 *   POST /api/admin/orders/:id/approve  -> approve + AUTO-EMAIL sa customer
 *   POST /api/admin/orders/:id/reject   -> reject + email
 *   POST /api/admin/orders/:id/undo     -> ibalik sa pending
 */
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const { PRODUCTS, SALE, STORE, SERVER, MAIL, PAYMONGO, GOOGLE, PATHS } = require('./config');
const store = require('./store');
const mailer = require('./mailer');
const gcash = require('./gcash');
const sheets = require('./googlesheet');

store.ensure();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

/* raw body for webhook signature */
app.use('/api/webhooks/paymongo', express.raw({ type: '*/*', limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

/* ================= SALE WINDOW ================= */
const PH_MS = 8 * 3600000;
function saleWindow(now) {
  const phNow = now + PH_MS;
  const phMidnight = Math.floor(phNow / 86400000) * 86400000;
  const open = phMidnight + SALE.openHour * 3600000 - PH_MS;
  return { open, close: open + SALE.lengthHours * 3600000 };
}
function saleState(now) {
  const t = now || Date.now();
  const w = saleWindow(t);
  const windowLive = SALE.enabled && t >= w.open && t < w.close;
  const live = SALE.enabled && (SALE.alwaysOn || windowLive);
  return {
    live,
    alwaysOn: SALE.alwaysOn,
    /* countdown lang kapag totoong window ang tumatakbo */
    countdown: live && !SALE.alwaysOn,
    open: w.open,
    close: w.close,
    msLeft: live && !SALE.alwaysOn ? w.close - t : 0,
    now: t
  };
}

/* ================= PRICE HELPERS ================= */
function priceOf(productId) {
  const p = PRODUCTS[productId];
  if (!p) return null;
  if (p.sale != null && saleState().live) return p.sale;
  return p.regular;
}
function publicProduct(p) {
  const live = saleState().live;
  const onSale = p.sale != null && live;
  return {
    id: p.id,
    name: p.name,
    subtitle: p.subtitle,
    price: onSale ? p.sale : p.regular,
    regular: p.regular,
    sale: p.sale,
    onSale,
    badge: p.badge || (onSale ? 'SALE' : null),
    deliveryNote: p.deliveryNote,
    features: p.features
  };
}

/* ================= HELPERS ================= */
function orderId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[crypto.randomInt(chars.length)];
  return 'CSV-' + code;
}
function lane(id) {
  const sum = String(id).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return ['A', 'B', 'C'][sum % 3];
}
function isEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim());
}
function isAdmin(req) {
  const token = req.get('x-admin-token') || req.query.token || '';
  if (!token || !SERVER.adminToken) return false;
  const a = Buffer.from(String(token));
  const b = Buffer.from(String(SERVER.adminToken));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function requireAdmin(req, res, next) {
  if (isAdmin(req)) return next();
  res.status(401).json({ error: 'Unauthorized. Kailangan ng admin token.' });
}

/* ================= UPLOAD (receipt) ================= */
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(PATHS.uploads, { recursive: true });
      cb(null, PATHS.uploads);
    },
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname) || '').toLowerCase().slice(0, 6);
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    }
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ok = /^image\/(jpeg|png|webp|heic|heif|gif)$/i.test(file.mimetype) || file.mimetype === 'application/pdf';
    if (!ok) return cb(new Error('Receipt dapat image (JPG/PNG/WEBP) o PDF.'));
    cb(null, true);
  }
});

/* ================= PUBLIC API ================= */

app.get('/api/sale', (req, res) => {
  const s = saleState();
  res.json({
    live: s.live,
    msLeft: s.msLeft,
    nextOpen: s.live ? null : (Date.now() < s.open ? s.open : s.open + 86400000),
    openHour: SALE.openHour,
    lengthHours: SALE.lengthHours,
    gateway: gcash.gatewayReady(),
    googleBackup: sheets.gasReady(),
    store: { brand: STORE.brand, email: STORE.email, gcashNumber: STORE.gcashNumber, gcashName: STORE.gcashName }
  });
});

app.get('/api/products', (req, res) => {
  res.json(Object.values(PRODUCTS).map(publicProduct));
});

app.post('/api/orders', (req, res) => {
  upload.single('receipt')(req, res, async (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Sobra ang laki ng file (max 8MB).' : err.message;
      return res.status(400).json({ error: msg });
    }
    try {
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim();
      const gcashRef = String(body.gcashRef || '').trim();
      let items = [];
      try {
        items = JSON.parse(body.items || '[]');
      } catch (e) {
        return res.status(400).json({ error: 'Hindi valid ang items.' });
      }
      if (!Array.isArray(items) || !items.length) {
        return res.status(400).json({ error: 'Pumili ng kahit isang produkto.' });
      }
      if (!name) return res.status(400).json({ error: 'Kailangan ang pangalan.' });
      if (!isEmail(email)) return res.status(400).json({ error: 'Hindi valid ang email address.' });
      if (!req.file) return res.status(400).json({ error: 'Kailangan ang screenshot o PDF ng resibo ng bayad.' });
      if (gcashRef && store.findByRef(gcashRef)) {
        return res.status(409).json({ error: 'Nagamit na ang GCash reference number na ito. Kung ikaw iyon, i-email lang kami.' });
      }

      /* Recompute prices server-side — hindi pinagkakatiwalaan ang client. */
      const priced = [];
      for (const it of items) {
        const p = PRODUCTS[it.id];
        if (!p) return res.status(400).json({ error: 'Hindi kilala ang produkto: ' + it.id });
        priced.push({ id: p.id, name: p.name, price: priceOf(p.id) });
      }
      const amount = priced.reduce((a, i) => a + i.price, 0);

      const order = {
        id: orderId(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'pending',
        verifiedVia: 'manual',
        name,
        email,
        gcashRef,
        items: priced,
        amount,
        receipt: {
          path: path.relative(PATHS.root, req.file.path),
          originalName: req.file.originalname,
          mime: req.file.mimetype,
          size: req.file.size
        },
        deliveryLinks: defaultDeliveryLinks(priced),
        notes: ''
      };
      await store.create(order);

      /* ===== SAVE DIN SA GOOGLE SHEET + DRIVE =====
         Ito ang kapalit ng Railway Volume — hindi mawawala kahit
         mag-restart o madelete ang server. */
      if (sheets.gasReady()) {
        try {
          const buf = fs.readFileSync(req.file.path);
          const b64 = buf.toString('base64');
          const result = await sheets.appendOrder(
            order, b64, req.file.mimetype, req.file.originalname
          );
          if (result.ok) {
            await store.update(order.id, {
              sheetRow: result.row || null,
              receiptDriveUrl: result.driveUrl || null,
              backedUp: 'google'
            });
          } else {
            console.warn('[sheets] backup failed:', result.error);
            await store.update(order.id, { backedUp: 'local-only', backupError: result.error });
          }
        } catch (e) {
          console.warn('[sheets]', e.message);
        }
      }

      /* notify store owner */
      const adminMsg = mailer.renderAdminNewOrder(order, 'manual');
      mailer.send({ to: STORE.email, subject: adminMsg.subject, html: adminMsg.html, text: adminMsg.text })
        .catch(() => {});

      res.status(201).json({
        ok: true,
        order: {
          id: order.id,
          status: order.status,
          amount: order.amount,
          items: order.items,
          receiptUrl: '/api/admin/receipt/' + order.id,
          createdAt: order.createdAt
        },
        message: 'Natanggap na namin ang order mo. Ihahatid ang file sa email mo pag na-approve.'
      });
    } catch (e) {
      console.error('[orders]', e);
      res.status(500).json({ error: 'May problema sa server. Subukan ulit.' });
    }
  });
});

/**
 * Hinahanap ang file ng produkto sa files/ folder — kahit ANO ang pangalan.
 * Kaya hindi mo kailangang i-rename ang mga kit mo:
 *   "Standard Kit.zip"  -> awtomatikong makikita para sa Standard Kit
 *   "Premium Kit.zip"   -> awtomatikong makikita para sa Premium Kit
 *
 * Priority: eksaktong pangalan muna, tapos keyword search.
 */
const FILE_RULES = {
  'skill-package': {
    label: 'Standard Kit (zip)',
    exact: ['skill-package.zip', 'standard-kit.zip', 'standard kit.zip'],
    keywords: ['standard', 'skill', 'basic']
  },
  'stickman-3d': {
    label: 'Premium Kit (zip)',
    exact: ['stickman-3d.zip', 'premium-kit.zip', 'premium kit.zip'],
    keywords: ['premium', 'stickman', 'pro']
  },
  'stickman-3d-templates': {
    label: 'Template pack',
    exact: ['stickman-3d-templates.zip'],
    keywords: ['template', 'templates']
  }
};

function listFiles() {
  try {
    return fs.readdirSync(PATHS.files).filter(f => !f.startsWith('.'));
  } catch (e) {
    return [];
  }
}

function findFile(productId) {
  const rule = FILE_RULES[productId];
  if (!rule) return null;
  const files = listFiles();
  const lower = files.map(f => ({ raw: f, low: f.toLowerCase() }));

  /* 1) eksaktong pangalan */
  for (const want of rule.exact) {
    const hit = lower.find(f => f.low === want);
    if (hit) return hit.raw;
  }
  /* 2) case-insensitive, may underscore/space variations */
  for (const want of rule.exact) {
    const norm = want.replace(/[-_ ]/g, '');
    const hit = lower.find(f => f.low.replace(/[-_ ]/g, '') === norm);
    if (hit) return hit.raw;
  }
  /* 3) keyword matching (pinaka-malaya) */
  for (const kw of rule.keywords) {
    const hit = lower.find(f => f.low.includes(kw) && /\.(zip|rar|7z|pdf)$/.test(f.low));
    if (hit) return hit.raw;
  }
  return null;
}

function fileUrl(name) {
  return '/files/' + encodeURIComponent(name);
}

function defaultDeliveryLinks(items) {
  const out = [];
  const used = new Set();

  for (const it of items) {
    const rule = FILE_RULES[it.id];
    if (!rule) continue;

    const file = findFile(it.id);
    if (file && !used.has(file)) {
      used.add(file);
      out.push({ label: rule.label, url: fileUrl(file) });
    } else if (it.id === 'stickman-3d') {
      /* template pack bilang extra, kung meron */
      const tpl = findFile('stickman-3d-templates');
      if (tpl && !used.has(tpl)) {
        used.add(tpl);
        out.push({ label: FILE_RULES['stickman-3d-templates'].label, url: fileUrl(tpl) });
      }
    }
  }
  return out;
}

app.get('/api/orders/:id', (req, res) => {
  const o = store.get(req.params.id);
  if (!o) return res.status(404).json({ error: 'Walang order na ganoon.' });
  res.json({
    id: o.id,
    status: o.status,
    verifiedVia: o.verifiedVia,
    amount: o.amount,
    items: o.items,
    createdAt: o.createdAt,
    approvedAt: o.approvedAt || null
  });
});

/* Customer clicks "GCash checkout" (optional, kung naka-setup ang gateway) */
app.post('/api/orders/:id/checkout', async (req, res) => {
  const o = store.get(req.params.id);
  if (!o) return res.status(404).json({ error: 'Walang order na ganoon.' });
  if (!gcash.gatewayReady()) {
    return res.status(503).json({
      error: 'Hindi pa available ang automatic GCash checkout. Gamitin ang manual na bayad + receipt upload.',
      gateway: false
    });
  }
  try {
    const session = await gcash.createGcashCheckout({
      order: o,
      amount: o.amount,
      description: o.items.map(i => i.name).join(' + ')
    });
    await store.update(o.id, { checkoutId: session.checkoutId, checkoutUrl: session.checkoutUrl });
    res.json({ ok: true, url: session.checkoutUrl });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

/* ================= AUTO-VERIFY WEBHOOK (PayMongo) ================= */
app.post('/api/webhooks/paymongo', async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body || {});
  const sig = req.get('paymongo-signature');
  if (!gcash.verifyWebhookSignature(raw, sig)) {
    console.warn('[webhook] invalid signature');
    return res.status(401).json({ error: 'Invalid signature' });
  }
  let event;
  try {
    event = JSON.parse(raw);
  } catch (e) {
    return res.status(400).json({ error: 'Bad JSON' });
  }
  const type = event?.data?.attributes?.type;
  const payment = event?.data?.attributes?.data;
  const meta = payment?.attributes?.metadata || payment?.attributes?.billing?.metadata || {};
  const orderId = meta.orderId || payment?.attributes?.reference_number;

  if (type === 'payment.paid' && orderId) {
    const o = store.get(orderId);
    if (o && o.status !== 'approved') {
      const amountPaid = (payment.attributes.amount || 0) / 100;
      if (amountPaid + 0.01 >= o.amount) {
        await approveOrder(o.id, {
          via: 'gateway',
          note: `PayMongo payment ${payment.id} — ₱${amountPaid}`,
          silent: true
        });
        console.log('[webhook] auto-approved', o.id);
      } else {
        console.warn('[webhook] amount mismatch', o.id, amountPaid, o.amount);
      }
    }
  }
  res.json({ received: true });
});

/* ================= APPROVE / REJECT ================= */

/**
 * Isang daan lang ang approval — manual (admin) o automatic (gateway).
 * Pag na-approve: auto-email sa customer (with download links).
 */
async function approveOrder(id, opts = {}) {
  const o = store.get(id);
  if (!o) return { ok: false, error: 'Walang order na ganoon.' };
  if (o.status === 'approved') return { ok: true, order: o, already: true };

  const updated = await store.update(id, {
    status: 'approved',
    approvedAt: new Date().toISOString(),
    approvedBy: opts.via || 'manual',
    verifiedVia: opts.via || 'manual',
    notes: [o.notes, opts.note].filter(Boolean).join(' | ')
  });

  /* i-update din ang status sa Google Sheet */
  if (sheets.gasReady()) {
    sheets.updateOrderStatus(updated.id, 'approved', {
      approvedAt: updated.approvedAt
    }).catch(e => console.warn('[sheets] status sync:', e.message));
  }

  /* AUTO-SEND SA CUSTOMER */
  const msg = mailer.renderCustomerApproved(updated);
  const sent = await mailer.send({ to: updated.email, subject: msg.subject, html: msg.html, text: msg.text });
  const finalOrder = await store.update(id, {
    customerEmail: {
      sentAt: new Date().toISOString(),
      ok: sent.ok,
      mode: sent.mode,
      error: sent.error || null,
      outboxFile: sent.file ? path.relative(PATHS.root, sent.file) : null
    }
  });

  console.log(`[approve] ${id} -> ${updated.email} (mail ${sent.ok ? 'ok' : 'FAILED'}, mode ${sent.mode})`);
  return { ok: true, order: finalOrder, mail: sent };
}

app.post('/api/admin/orders/:id/approve', requireAdmin, async (req, res) => {
  const result = await approveOrder(req.params.id, {
    via: 'manual',
    note: (req.body && req.body.note) || `Approved by admin`,
    silent: false
  });
  if (!result.ok) return res.status(404).json(result);
  res.json({ ok: true, order: result.order, mail: result.mail, already: !!result.already });
});

app.post('/api/admin/orders/:id/reject', requireAdmin, async (req, res) => {
  const o = store.get(req.params.id);
  if (!o) return res.status(404).json({ error: 'Walang order na ganoon.' });
  const reason = (req.body && req.body.reason) || 'Hindi ma-verify ang bayad.';
  const updated = await store.update(req.params.id, {
    status: 'rejected',
    rejectedAt: new Date().toISOString(),
    rejectReason: reason
  });
  const text = `Kumusta ${o.name || ''},\n\nHindi namin ma-verify ang bayad para sa order ${o.id} (${mailer.fmtPeso(o.amount)}).\nDahilan: ${reason}\n\nKung nakabayad ka na, i-reply lang ito kasama ang malinaw na screenshot ng resibo at GCash reference number, at aayusin namin agad.\n\nSalamat,\n${STORE.brand}`;
  const sent = await mailer.send({
    to: o.email,
    subject: `Order ${o.id} — kailangan ng dagdag na detalye`,
    text,
    html: `<div style="font-family:system-ui,sans-serif;line-height:1.6"><pre style="white-space:pre-wrap;font-family:inherit">${text}</pre></div>`
  });
  res.json({ ok: true, order: updated, mail: sent });
});

app.post('/api/admin/orders/:id/undo', requireAdmin, async (req, res) => {
  const o = store.get(req.params.id);
  if (!o) return res.status(404).json({ error: 'Walang order na ganoon.' });
  const updated = await store.update(req.params.id, {
    status: 'pending',
    approvedAt: null,
    rejectedAt: null,
    rejectReason: null
  });
  res.json({ ok: true, order: updated });
});

/* ================= ADMIN READ ================= */
app.get('/api/admin/stats', requireAdmin, (req, res) => {
  res.json({ ...store.stats(), sale: saleState(), mailMode: MAIL.mode, gateway: gcash.gatewayReady(), googleBackup: sheets.gasReady() });
});

app.get('/api/admin/orders', requireAdmin, (req, res) => {
  const list = store.all().map(o => ({
    id: o.id,
    createdAt: o.createdAt,
    approvedAt: o.approvedAt || null,
    status: o.status,
    verifiedVia: o.verifiedVia,
    name: o.name,
    email: o.email,
    gcashRef: o.gcashRef,
    amount: o.amount,
    items: o.items,
    receipt: o.receipt,
    receiptUrl: o.receipt ? '/api/admin/receipt/' + o.id : null,
    reconHint: gcash.manualReconHint(o),
    customerEmail: o.customerEmail || null,
    rejectReason: o.rejectReason || null
  }));
  res.json({ orders: list, stats: store.stats() });
});

app.get('/api/admin/receipt/:id', requireAdmin, (req, res) => {
  const o = store.get(req.params.id);
  if (!o || !o.receipt) return res.status(404).json({ error: 'Walang receipt.' });
  const file = path.join(PATHS.root, o.receipt.path);
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'Nawawala ang file.' });
  res.setHeader('Content-Disposition', 'inline; filename="' + path.basename(file) + '"');
  res.type(o.receipt.mime || 'application/octet-stream');
  res.sendFile(file);
});

/* Login: kailangan lang ng token, para magamit ng admin dashboard */
app.post('/admin/login', (req, res) => {
  const pass = (req.body && (req.body.token || req.body.password)) || '';
  if (pass && pass === SERVER.adminToken) return res.json({ ok: true, token: SERVER.adminToken });
  res.status(401).json({ error: 'Mali ang admin password.' });
});

/* ================= STATIC ================= */
/* Tutorial video: 204 kapag wala pa ang file, para walang 404 sa console.
   Ilagay lang ang tutorial.mp4 sa files/ folder at automatic itong lalabas. */
app.get('/tutorial.mp4', (req, res) => {
  const video = path.join(PATHS.files, 'tutorial.mp4');
  if (!fs.existsSync(video)) return res.status(204).end();
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(video, { headers: { 'Accept-Ranges': 'bytes' } });
});

app.use('/files', express.static(PATHS.files, {
  setHeaders: (res) => res.setHeader('X-Robots-Tag', 'noindex')
}));
app.use('/admin', express.static(path.join(PATHS.public, 'admin')));
app.use(express.static(PATHS.public, { extensions: ['html'] }));

app.get('/health', (req, res) => res.json({ ok: true, uptime: process.uptime() }));

/* error handler */
app.use((err, req, res, next) => {
  console.error('[error]', err.message);
  res.status(500).json({ error: 'Server error.' });
});

app.listen(SERVER.port, '0.0.0.0', () => {
  const s = saleState();
  console.log('────────────────────────────────────────────');
  console.log(` Carl Skill Sale server  → http://0.0.0.0:${SERVER.port}`);
  console.log(` Admin dashboard         → /admin  (token: ${SERVER.adminToken})`);
  console.log(` Mega sale: ${s.live ? 'LIVE' : 'CLOSED'}  |  Mail mode: ${MAIL.mode}  |  GCash auto-verify: ${gcash.gatewayReady() ? 'ON' : 'OFF (manual)'}`);
  console.log('────────────────────────────────────────────');
});
