'use strict';
/**
 * GCASH VERIFICATION
 * ==================
 * Mahalagang katotohanan:
 *   ❌ HINDI kayang i-check ng website ang raw GCash Send Money transaction.
 *      Walang public API ang GCash para diyan — kailangan ng GCash for
 *      Business account + approval, at kahit doon, hindi mo mababasa ang
 *      personal Send Money ng ibang tao.
 *
 *   ✅ Ang tanging paraan para AUTOMATIC talaga ang verification:
 *      gumamit ng payment gateway na siyang tatanggap ng bayad at
 *      mag-we-webhook sa site mo. Dito: PayMongo (GCash + Maya + cards).
 *
 * Kaya may tatlong "mode" ang system:
 *
 *   1) 'manual'  (default, gumagana agad)
 *      - Customer: upload ng receipt + reference number
 *      - Ikaw: i-click ang "Approve" sa /admin
 *      - Automatic na ipapadala ang email sa customer
 *
 *   2) 'gateway' (automatic 100%, kailangan ng PayMongo account)
 *      - Customer: i-click ang "Bayad via GCash" -> GCash checkout page
 *      - Nagbabayad siya -> PayMongo webhook -> AUTO-APPROVE + AUTO-EMAIL
 *      - Wala kang kailangang i-click
 *
 *   3) 'gateway + manual' (pinaka-flexible: alinman sa dalawa)
 */
const crypto = require('crypto');
const { PAYMONGO } = require('./config');

function gatewayReady() {
  return !!(PAYMONGO.enabled && PAYMONGO.secretKey);
}

/**
 * Gumagawa ng GCash checkout link via PayMongo Checkout Sessions API.
 * Docs: https://developers.paymongo.com/reference/checkout-session-resource
 */
async function createGcashCheckout({ order, amount, description }) {
  if (!gatewayReady()) {
    const err = new Error('Hindi pa naka-setup ang PayMongo (PAYMONGO_ENABLED / PAYMONGO_SECRET_KEY).');
    err.code = 'GATEWAY_OFF';
    throw err;
  }
  const auth = Buffer.from(PAYMONGO.secretKey + ':').toString('base64');
  const { SERVER } = require('./config');
  const body = {
    data: {
      attributes: {
        line_items: [
          {
            name: description,
            quantity: 1,
            amount: Math.round(amount * 100), // sentimo
            currency: 'PHP'
          }
        ],
        payment_method_types: ['gcash'],
        description,
        reference_number: order.id,
        send_email_receipt: true,
        show_description: true,
        show_line_items: true,
        success_url: (SERVER.baseUrl || '') + '/?paid=' + encodeURIComponent(order.id),
        cancel_url: (SERVER.baseUrl || '') + '/?cancelled=' + encodeURIComponent(order.id),
        metadata: {
          orderId: order.id,
          customerEmail: order.email || '',
          customerName: order.name || ''
        }
      }
    }
  };

  const res = await fetch(PAYMONGO.apiBase + '/checkout_sessions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Basic ' + auth
    },
    body: JSON.stringify(body)
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (json && json.errors && json.errors[0] && json.errors[0].detail) || 'PayMongo checkout failed';
    const err = new Error(msg);
    err.code = 'GATEWAY_ERROR';
    throw err;
  }
  return {
    checkoutId: json.data.id,
    checkoutUrl: json.data.attributes.checkout_url
  };
}

/**
 * Verifies a PayMongo webhook signature.
 * Header: Paymongo-Signature: t=<ts>,te=<test_sig>,li=<live_sig>
 * Signature = HMAC-SHA256(secret, `${ts}.${rawBody}`)
 */
function verifyWebhookSignature(rawBody, headerValue) {
  if (!PAYMONGO.webhookSecret) return false;
  if (!headerValue) return false;
  try {
    const parts = {};
    String(headerValue).split(',').forEach(p => {
      const i = p.indexOf('=');
      if (i > -1) parts[p.slice(0, i).trim()] = p.slice(i + 1).trim();
    });
    const ts = parts.t;
    const sig = parts.li || parts.te;
    if (!ts || !sig) return false;
    const expected = crypto
      .createHmac('sha256', PAYMONGO.webhookSecret)
      .update(`${ts}.${rawBody}`)
      .digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(sig);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch (e) {
    return false;
  }
}

/** Stage ng manual flow — para malaman agad ng system kung mukhang bayad na. */
function manualReconHint(order) {
  if (!order) return '';
  if (order.receipt && order.gcashRef) return 'May receipt at reference — ready for approval.';
  if (order.gcashRef && !order.receipt) return 'May reference number pero walang receipt.';
  if (!order.gcashRef && order.receipt) return 'May receipt pero walang reference number.';
  return 'Wala pang receipt at reference — huwag i-approve.';
}

module.exports = { gatewayReady, createGcashCheckout, verifyWebhookSignature, manualReconHint };
