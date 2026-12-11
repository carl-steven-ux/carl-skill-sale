'use strict';
/**
 * Email sender.
 * - mode 'log'  -> isinusulat sa data/outbox/*.txt (dev / walang SMTP)
 * - mode 'smtp' -> totoong ipapadala via nodemailer
 * Parehong HTML at text version, kasama ang download links.
 */
const fs = require('fs');
const path = require('path');
const { MAIL, PATHS, SERVER, STORE } = require('./config');

let transporter = null;
function getTransporter() {
  if (transporter) return transporter;
  const nodemailer = require('nodemailer');
  transporter = nodemailer.createTransport({
    host: MAIL.smtp.host,
    port: MAIL.smtp.port,
    secure: MAIL.smtp.secure,
    auth: { user: MAIL.smtp.user, pass: MAIL.smtp.pass }
  });
  return transporter;
}

function fmtPeso(n) {
  return '₱' + Number(n || 0).toLocaleString('en-PH');
}

function absUrl(u) {
  if (!u) return '';
  if (/^https?:/i.test(u)) return u;
  return (SERVER.baseUrl || '') + u;
}

function renderCustomerApproved(order) {
  const name = order.name || 'kaibigan';
  const items = (order.items || [])
    .map(it => `<tr>
        <td style="padding:10px 12px;border-bottom:1px solid #2b2b40;color:#f5f5fa">${it.name}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #2b2b40;color:#f5f5fa;text-align:right;white-space:nowrap">${fmtPeso(it.price)}</td>
      </tr>`)
    .join('');

  const links = (order.deliveryLinks || [])
    .map(l => `<li style="margin-bottom:10px">
        <a href="${absUrl(l.url)}" style="background:#ff8a1e;color:#161006;text-decoration:none;font-weight:800;padding:11px 20px;border-radius:999px;display:inline-block">
          ⬇ ${escapeHtml(l.label || 'I-download')}
        </a>
        <div style="color:#a7a7bd;font-size:12px;margin-top:6px">${escapeHtml(absUrl(l.url))}</div>
      </li>`)
    .join('');

  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#0d0d15;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
  <div style="max-width:600px;margin:0 auto;padding:28px 18px">
    <div style="background:#171724;border:1px solid #2b2b40;border-radius:20px;overflow:hidden">
      <div style="background:linear-gradient(100deg,#ff6a00,#ff9b22);padding:22px 24px;color:#150b02">
        <div style="font-size:12px;font-weight:900;letter-spacing:.12em;text-transform:uppercase">${STORE.brand}</div>
        <div style="font-size:23px;font-weight:900;margin-top:4px">✅ Bayad na — approved ang order mo!</div>
      </div>
      <div style="padding:24px">
        <p style="color:#f5f5fa;font-size:15px;line-height:1.6;margin:0 0 14px">Kumusta ${escapeHtml(name)},</p>
        <p style="color:#a7a7bd;font-size:14.5px;line-height:1.65;margin:0 0 18px">
          Na-verify na namin ang bayad mo. Heto na ang mga file mo. Salamat sa pag-order sa ${STORE.brand}!
        </p>
        <div style="background:#0d0d15;border:1px solid #2b2b40;border-radius:14px;padding:14px 16px;margin-bottom:20px">
          <table style="width:100%;border-collapse:collapse;font-size:13.5px">
            <tr><td style="padding:6px 0;color:#a7a7bd">Order</td><td style="padding:6px 0;color:#f5f5fa;text-align:right;font-weight:800">${escapeHtml(order.id)}</td></tr>
            <tr><td style="padding:6px 0;color:#a7a7bd">GCash reference</td><td style="padding:6px 0;color:#f5f5fa;text-align:right">${escapeHtml(order.gcashRef || '—')}</td></tr>
          </table>
          <table style="width:100%;border-collapse:collapse;font-size:13.5px;margin-top:8px">${items}
            <tr><td style="padding:10px 12px;color:#a7a7bd;font-weight:800">Total</td>
                <td style="padding:10px 12px;color:#ff9b22;font-weight:900;text-align:right">${fmtPeso(order.amount)}</td></tr>
          </table>
        </div>
        <div style="font-size:15px;font-weight:900;color:#f5f5fa;margin:0 0 12px">Ang mga file mo:</div>
        <ul style="list-style:none;padding:0;margin:0 0 18px">${links || '<li style="color:#a7a7bd;font-size:13.5px">I-email namin ang file sa loob ng 24 oras.</li>'}</ul>
        <p style="color:#a7a7bd;font-size:13px;line-height:1.6;margin:0">
          Paano i-add sa Claude: <b style="color:#f5f5fa">Menu ≡ › Customize › Skills › +</b>, piliin ang file, tapos i-ON.
          Siguraduhin ding naka-ON ang code execution sa <b style="color:#f5f5fa">Settings › Capabilities</b>.
        </p>
        <p style="color:#a7a7bd;font-size:13px;line-height:1.6;margin:14px 0 0">
          May tanong? I-reply lang ito o mag-email sa <a href="mailto:${STORE.email}" style="color:#ff9b22">${STORE.email}</a>.
        </p>
      </div>
      <div style="padding:14px 24px;border-top:1px solid #2b2b40;color:#6d6d85;font-size:11.5px">
        ${STORE.brand} • Skill files via email • Isang bayad lang, walang subscription.
      </div>
    </div>
  </div></body></html>`;

  const text = [
    `${STORE.brand} — APPROVED ang order mo`,
    '',
    `Kumusta ${name},`,
    'Na-verify na namin ang bayad mo. Salamat sa pag-order!',
    '',
    `Order: ${order.id}`,
    `GCash reference: ${order.gcashRef || '-'}`,
    'Items:',
    ...(order.items || []).map(it => `  - ${it.name}: ${fmtPeso(it.price)}`),
    `Total: ${fmtPeso(order.amount)}`,
    '',
    'Download links:',
    ...(order.deliveryLinks || []).map(l => `  - ${l.label || 'File'}: ${absUrl(l.url)}`),
    '',
    'Paano i-add sa Claude: Menu > Customize > Skills > + , piliin ang file, i-ON.',
    `May tanong? ${STORE.email}`
  ].join('\n');

  return {
    subject: `✅ Approved — ang files mo mula sa ${STORE.brand} (${order.id})`,
    html,
    text
  };
}

function renderAdminNewOrder(order, mode) {
  const kind = mode === 'auto' ? 'AUTO-VERIFIED (gateway)' : 'BAGONG ORDER — kailangan ng approval';
  const items = (order.items || []).map(it => `  - ${it.name}: ${fmtPeso(it.price)}`).join('\n');
  const text = [
    `${kind}`,
    '',
    `Order: ${order.id}`,
    `Pangalan: ${order.name || '-'}`,
    `Email: ${order.email || '-'}`,
    `GCash ref: ${order.gcashRef || '-'}`,
    `Total: ${fmtPeso(order.amount)}`,
    'Items:',
    items,
    '',
    `Receipt file: ${order.receipt ? order.receipt.path : '(wala)'}`,
    `Review: ${(SERVER.baseUrl || '')}/admin`
  ].join('\n');
  const html = `<pre style="font-family:ui-monospace,Menlo,monospace;font-size:13px;background:#0d0d15;color:#f5f5fa;padding:18px;border-radius:12px">${escapeHtml(text)}</pre>`;
  return { subject: `[${mode === 'auto' ? 'AUTO' : 'PENDING'}] ${order.id} — ${fmtPeso(order.amount)}`, html, text };
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function writeOutbox(to, subject, text, html) {
  fs.mkdirSync(PATHS.outbox, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safe = String(to).replace(/[^a-z0-9@._-]/gi, '_');
  const base = path.join(PATHS.outbox, `${stamp}__${safe}`);
  fs.writeFileSync(base + '.txt', `TO: ${to}\nSUBJECT: ${subject}\n\n${text}\n`);
  if (html) fs.writeFileSync(base + '.html', html);
  return base;
}

/**
 * @param {object} msg { to, subject, text, html }
 * @returns {Promise<{ok:boolean, mode:string, file?:string, error?:string}>}
 */
/* ===== HTTPS email API (Brevo) — gumagana kahit blocked ang SMTP ports ===== */
async function sendViaBrevo(msg) {
  const body = {
    sender: { email: MAIL.brevoSender, name: STORE.brand },
    to: [{ email: msg.to }],
    subject: msg.subject,
    htmlContent: msg.html,
    textContent: msg.text
  };
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': MAIL.brevoApiKey,
      'content-type': 'application/json',
      accept: 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Brevo ${res.status}: ${txt.slice(0, 200)}`);
  }
  return true;
}

async function send(msg) {
  /* mode 'brevo' = HTTPS API (inirerekomenda sa Railway) */
  if (MAIL.mode === 'brevo') {
    try {
      await sendViaBrevo(msg);
      return { ok: true, mode: 'brevo' };
    } catch (err) {
      const file = writeOutbox(msg.to, msg.subject, msg.text, msg.html);
      console.error('[mail] Brevo failed:', err.message);
      return { ok: false, mode: 'brevo', file, error: err.message };
    }
  }
  if (MAIL.mode !== 'smtp') {
    const file = writeOutbox(msg.to, msg.subject, msg.text, msg.html);
    return { ok: true, mode: 'log', file };
  }
  try {
    await getTransporter().sendMail({
      from: MAIL.from,
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      html: msg.html
    });
    return { ok: true, mode: 'smtp' };
  } catch (err) {
    const file = writeOutbox(msg.to, msg.subject, msg.text, msg.html);
    console.error('[mail] SMTP failed:', err.message);
    return { ok: false, mode: 'smtp', file, error: err.message };
  }
}

module.exports = { send, renderCustomerApproved, renderAdminNewOrder, writeOutbox, fmtPeso };
