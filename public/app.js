/* ============================================================
   CARL SKILL SALE — storefront
   ============================================================ */
var lang = 'tl';
var PRODUCTS = [];
var SALE = { live: false, gateway: false, msLeft: 0 };
var cart = [];
var receiptFile = null;
var orderCode = '';
var lastOrderId = null;
var COLORS = ['#ff8a1e', '#ffa04d', '#f97316', '#ffffff', '#facc15', '#38bdf8', '#a78bfa'];

function $(id) { return document.getElementById(id); }
function peso(n) { return '₱' + Number(n || 0).toLocaleString('en-PH'); }
function t(tl, en) { return lang === 'tl' ? tl : en; }

/* ================= ORDER CODE ================= */
function generateOrderCode() {
  var saved = null;
  try { saved = sessionStorage.getItem('carlOrderCode'); } catch (e) {}
  if (saved) return saved;
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var code = 'CSV-';
  for (var i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  try { sessionStorage.setItem('carlOrderCode', code); } catch (e) {}
  return code;
}

/* ================= LANGUAGE ================= */
function setLang(l, silent) {
  lang = l;
  document.documentElement.lang = l === 'tl' ? 'fil' : 'en';
  document.querySelectorAll('[data-tl]').forEach(function (el) {
    var v = l === 'tl' ? el.dataset.tl : el.dataset.en;
    if (v != null) el.textContent = v;
  });
  document.querySelectorAll('[data-tl-ph]').forEach(function (el) {
    el.placeholder = l === 'tl' ? el.dataset.tlPh : el.dataset.enPh;
  });
  document.querySelectorAll('[data-tl-aria]').forEach(function (el) {
    el.setAttribute('aria-label', l === 'tl' ? el.dataset.tlAria : el.dataset.enAria);
  });
  var bTl = $('btnTl'), bEn = $('btnEn');
  if (bTl) bTl.classList.toggle('active', l === 'tl');
  if (bEn) bEn.classList.toggle('active', l === 'en');
  renderProducts();
  renderCart();
  updateOrderPreview();
  updateSaleBar();
  var bTl2 = $('btnTl'), bEn2 = $('btnEn');
  if (bTl2) bTl2.setAttribute('aria-pressed', String(l === 'tl'));
  if (bEn2) bEn2.setAttribute('aria-pressed', String(l === 'en'));
  document.documentElement.setAttribute('data-lang', l);
  try { localStorage.setItem('carlLang', l); } catch (e) {}
  if (!silent) showToast(l === 'tl' ? '🇵🇭 Tagalog' : '🇬🇧 English');
}
function copyPrompt(btn) {
  copyText(lang === 'tl' ? btn.dataset.copyTl : btn.dataset.copyEn);
}

/* ================= COPY / TOAST ================= */
function showToast(msg) {
  var el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(function () { el.classList.remove('show'); }, 2400);
}
function fallbackCopy(text) {
  var ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(t('✅ Na-copy na!', '✅ Copied!'));
  } catch (e) {
    showToast(text);
  }
  document.body.removeChild(ta);
}
function copyText(text) {
  var ok = function () { showToast(t('✅ Na-copy na!', '✅ Copied!')); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(ok).catch(function () { fallbackCopy(text); });
  } else {
    fallbackCopy(text);
  }
}
function copyOrderCode() { copyText(orderCode); }

/* ================= PRODUCTS ================= */
function renderProducts() {
  var grid = $('productGrid');
  if (!grid) return;
  grid.innerHTML = '';
  PRODUCTS.forEach(function (p) {
    var inCart = cart.indexOf(p.id) > -1;
    var card = document.createElement('article');
    card.className = 'product-card' + (p.id === 'stickman-3d' ? ' premium' : '') + (inCart ? ' selected' : '');

    var badge = '';
    if (p.badge) {
      badge = '<span class="p-badge' + (p.badge === 'NEW' ? ' new' : '') + '">' +
        (p.badge === 'NEW' ? t('BAGO', 'NEW') : p.badge) + '</span>';
    }
    var priceHtml = '<b>' + peso(p.price) + '</b>';
    if (p.onSale && p.regular > p.price) {
      priceHtml = '<b>' + peso(p.price) + '</b><s>' + peso(p.regular) + '</s>' +
        '<span class="p-off">SAVE ' + peso(p.regular - p.price) + '</span>';
    }
    var feats = ((lang === 'tl' ? p.features : (p.features_en || p.features)) || [])
      .map(function (f) { return '<li>' + escapeHtml(f) + '</li>'; }).join('');

    card.innerHTML =
      '<div class="p-top"><div class="p-icon">' + (p.id === 'stickman-3d' ? '🕺' : '🎬') + '</div>' + badge + '</div>' +
      '<h3>' + escapeHtml(p.name) + '</h3>' +
      '<p class="p-sub">' + escapeHtml((lang === 'tl' ? p.subtitle : (p.subtitle_en || p.subtitle)) || '') + '</p>' +
      '<div class="p-price">' + priceHtml + '</div>' +
      '<ul class="p-features">' + feats + '</ul>' +
      '<div class="p-actions">' +
        '<button class="p-select" type="button" aria-pressed="' + inCart + '" data-id="' + p.id + '">' +
          (inCart ? '✓ ' + t('Nasa order na', 'In your order') : '+ ' + t('Idagdag sa order', 'Add to order')) +
        '</button>' +
        '<div class="p-delivery">' + escapeHtml('📧 ' + ((lang === 'tl' ? p.deliveryNote : (p.deliveryNote_en || p.deliveryNote)) || '')) + '</div>' +
      '</div>';

    card.querySelector('.p-select').addEventListener('click', function () {
      toggleProduct(p.id);
    });
    grid.appendChild(card);
  });
}
function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function toggleProduct(id) {
  var i = cart.indexOf(id);
  if (i > -1) cart.splice(i, 1);
  else cart.push(id);
  renderProducts();
  renderCart();
  updateOrderPreview();
}
function cartProducts() {
  return cart.map(function (id) {
    return PRODUCTS.find(function (p) { return p.id === id; });
  }).filter(Boolean);
}
function cartTotal() {
  return cartProducts().reduce(function (a, p) { return a + p.price; }, 0);
}
function renderCart() {
  var bar = $('cartBar');
  var items = $('cartItems');
  var total = $('cartTotal');
  var mb = $('mbPrice');
  if (mb) mb.textContent = peso(cartTotal());
  if (!bar) return;
  if (!cart.length) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  items.textContent = cartProducts().map(function (p) { return p.name; }).join(' + ');
  total.textContent = peso(cartTotal());
  renderPaySummary();
}

function renderPaySummary() {
  var box = $('paySummary');
  if (!box) return;
  var ps = cartProducts();
  if (!ps.length) {
    box.innerHTML = '<div class="pay-line"><span class="empty">' + t('Wala pang napiling skill — pumili sa taas.', 'No skill selected yet — pick one above.') + '</span></div>';
    return;
  }
  var rows = ps.map(function (p) {
    return '<div class="pay-line"><span>' + escapeHtml(p.name) + '</span><b>' + peso(p.price) + '</b></div>';
  }).join('');
  box.innerHTML = rows +
    '<div class="pay-line total"><span>' + t('Total na babayaran', 'Total to pay') + '</span><b>' + peso(cartTotal()) + '</b></div>';
  var head = $('payHeading');
  if (head) head.textContent = t('Magbayad ng ' + peso(cartTotal()), 'Pay ' + peso(cartTotal()));
  var gi = $('gcashInstructions');
  if (gi) {
    gi.textContent = lang === 'tl'
      ? 'Sa GCash: Send Money, ilagay ang number at ' + peso(cartTotal()) + ', at isulat ang order code sa message.'
      : 'On GCash: Send Money, enter the number and ' + peso(cartTotal()) + ', and write the order code in the message.';
  }
}

/* ================= SALE BAR ================= */
var saleTimer = null;
function updateSaleBar() {
  var bar = $('megaSale');
  var pill = $('salePill');
  var showBar = SALE.live && SALE.countdown;
  if (bar) bar.hidden = !showBar;
  if (pill) pill.hidden = !SALE.live;
  if (!showBar || !saleTimer) return;
  var total = Math.max(0, Math.ceil(SALE.msLeft / 1000));
  var h = $('saleHours'), m = $('saleMinutes'), s = $('saleSeconds');
  if (h) h.textContent = String(Math.floor(total / 3600)).padStart(2, '0');
  if (m) m.textContent = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  if (s) s.textContent = String(total % 60).padStart(2, '0');
}
function startSaleClock() {
  clearInterval(saleTimer);
  saleTimer = setInterval(function () {
    if (SALE.live && SALE.countdown) {
      SALE.msLeft -= 1000;
      if (SALE.msLeft <= 0) loadSale();
    }
    updateSaleBar();
  }, 1000);
}

/* ================= ORDER TEXT ================= */
function orderText() {
  var name = ($('fName') || {}).value || '';
  var email = ($('fEmail') || {}).value || '';
  var ref = ($('fRef') || {}).value || '';
  var ps = cartProducts();
  var lines = [];
  if (lang === 'tl') {
    lines.push('Hi! Mag-order ako ng sumusunod gamit ang GCash:');
    lines.push('Order code: ' + orderCode);
    ps.forEach(function (p) { lines.push('• ' + p.name + ' — ' + peso(p.price)); });
    lines.push('Total: ' + peso(cartTotal()));
    lines.push('Pangalan: ' + (name.trim() || '(pangalan mo)'));
    lines.push('Email: ' + (email.trim() || '(email mo)'));
    lines.push('GCash reference: ' + (ref.trim() || '(reference number)'));
  } else {
    lines.push('Hi! I would like to order the following via GCash:');
    lines.push('Order code: ' + orderCode);
    ps.forEach(function (p) { lines.push('• ' + p.name + ' — ' + peso(p.price)); });
    lines.push('Total: ' + peso(cartTotal()));
    lines.push('Name: ' + (name.trim() || '(your name)'));
    lines.push('Email: ' + (email.trim() || '(your email)'));
    lines.push('GCash reference: ' + (ref.trim() || '(reference number)'));
  }
  return lines.join('\n');
}
function updateOrderPreview() {
  var el = $('orderPreview');
  if (el) el.textContent = orderText();
}

/* ================= RECEIPT UPLOAD ================= */
function setReceipt(file) {
  var box = $('uploadBox');
  var prev = $('receiptPreview');
  var inner = $('uploadInner');
  var inp = $('fReceipt');

  if (!file) {
    receiptFile = null;
    if (box) box.classList.remove('has-file');
    if (prev) { prev.hidden = true; prev.removeAttribute('src'); }
    if (inner) inner.hidden = false;
    return;
  }
  var max = 8 * 1024 * 1024;
  if (file.size > max) {
    showToast(t('Sobra ang laki (max 8MB).', 'File too large (max 8MB).'));
    if (inp) inp.value = '';
    return;
  }
  var okType = /^image\//.test(file.type) || file.type === 'application/pdf';
  if (!okType) {
    showToast(t('Image o PDF lang ang pwede.', 'Only images or PDF are allowed.'));
    if (inp) inp.value = '';
    return;
  }
  receiptFile = file;
  if (box) { box.classList.add('has-file'); box.classList.remove('invalid'); }
  if (inner) inner.hidden = true;

  if (prev) {
    if (/^image\//.test(file.type)) {
      var reader = new FileReader();
      reader.onload = function (e) {
        prev.src = e.target.result;
        prev.hidden = false;
      };
      reader.readAsDataURL(file);
    } else {
      prev.hidden = true;
    }
  }
  showToast(t('✅ Naka-attach na ang resibo', '✅ Receipt attached'));
}

/* ================= SUBMIT ================= */
function validateForm() {
  var name = $('fName'), email = $('fEmail'), ref = $('fRef');
  [name, email, ref].forEach(function (el) { if (el) el.classList.remove('invalid'); });
  var ub0 = $('uploadBox');
  if (ub0) ub0.classList.remove('invalid');
  var problems = [];

  if (!cart.length) problems.push(t('Pumili muna ng skill sa itaas.', 'Pick a skill above first.'));
  if (!name.value.trim()) { name.classList.add('invalid'); problems.push(t('Ilagay ang pangalan mo.', 'Enter your name.')); }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) {
    email.classList.add('invalid');
    problems.push(t('Ilagay ang tamang email address.', 'Enter a valid email address.'));
  }
  if (!$('fRef').value.trim()) {
    ref.classList.add('invalid');
    problems.push(t('Ilagay ang GCash reference number.', 'Enter the GCash reference number.'));
  }
  if (!receiptFile) {
    var ub = $('uploadBox');
    if (ub) ub.classList.add('invalid');
    problems.push(t('I-upload ang resibo ng bayad — required ito.', 'Upload your payment receipt — this is required.'));
  }
  return problems;
}

function setStatus(kind, html) {
  var c = $('statusCard');
  if (!c) return;
  c.className = 'status-card ' + kind;
  c.innerHTML = html;
  c.hidden = false;
  c.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function submitOrder() {
  var problems = validateForm();
  if (problems.length) {
    setStatus('err', '<span class="big">' + t('Kulang pa ang detalye', 'Some details are missing') + '</span>' +
      '<ul style="margin:8px 0 0 18px">' + problems.map(function (p) { return '<li>' + escapeHtml(p) + '</li>'; }).join('') + '</ul>');
    return;
  }

  var btn = $('submitOrderBtn');
  var original = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = t('⏳ Sinesend...', '⏳ Sending...');

  var fd = new FormData();
  fd.append('name', $('fName').value.trim());
  fd.append('email', $('fEmail').value.trim());
  fd.append('gcashRef', $('fRef').value.trim());
  fd.append('orderCode', orderCode);
  fd.append('items', JSON.stringify(cart.map(function (id) { return { id: id }; })));
  fd.append('receipt', receiptFile);

  fetch('/api/orders', { method: 'POST', body: fd })
    .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, data: j }; }); })
    .then(function (res) {
      btn.disabled = false;
      btn.innerHTML = original;
      if (!res.ok) {
        setStatus('err', '<span class="big">' + t('Hindi natuloy', 'Could not send') + '</span>' + escapeHtml(res.data.error || 'Error'));
        document.dispatchEvent(new Event('ccs:error'));
        return;
      }
      lastOrderId = res.data.order.id;
      document.dispatchEvent(new Event('ccs:success'));
      confettiBurst(window.innerWidth / 2, window.innerHeight * 0.55, 70);
      setStatus('ok',
        '<span class="big">✅ ' + t('Natanggap na ang order mo!', 'Order received!') + '</span>' +
        t('Order code mo: ', 'Your order code: ') + '<b>' + escapeHtml(res.data.order.id) + '</b><br>' +
        t('Total: ', 'Total: ') + '<b>' + peso(res.data.order.amount) + '</b><br><br>' +
        t('Ive-verify namin ang bayad mo. Pag na-approve, <b>automatic kang makakatanggap ng email</b> na may download links sa <b>' + escapeHtml($('fEmail').value.trim()) + '</b>.',
          'We will verify your payment. Once approved, <b>you automatically get an email</b> with your download links at <b>' + escapeHtml($('fEmail').value.trim()) + '</b>.') +
        '<div class="status-actions">' +
          '<button class="btn" type="button" onclick="checkStatus()">' + t('🔍 Tingnan ang status', '🔍 Check status') + '</button>' +
          '<a class="btn" href="mailto:clipscarl43@gmail.com?subject=Order%20' + encodeURIComponent(res.data.order.id) + '">' + t('✉️ Email kami', '✉️ Email us') + '</a>' +
        '</div>');
      startStatusPolling();
    })
    .catch(function () {
      btn.disabled = false;
      btn.innerHTML = original;
      setStatus('err', '<span class="big">' + t('Walang koneksyon', 'Connection problem') + '</span>' +
        t('Subukan ulit, o i-email ang order code at resibo sa clipscarl43@gmail.com.', 'Try again, or email your order code and receipt to clipscarl43@gmail.com.'));
    });
}

/* ================= STATUS ================= */
var pollTimer = null;
function startStatusPolling() {
  clearInterval(pollTimer);
  pollTimer = setInterval(function () {
    if (!lastOrderId) return clearInterval(pollTimer);
    fetch('/api/orders/' + encodeURIComponent(lastOrderId))
      .then(function (r) { return r.json(); })
      .then(function (o) {
        if (o.status === 'approved') {
          clearInterval(pollTimer);
          confettiBurst(window.innerWidth / 2, window.innerHeight * 0.5, 90);
          setStatus('ok',
            '<span class="big">🎉 ' + t('APPROVED na ang order mo!', 'Your order is APPROVED!') + '</span>' +
            t('I-check ang email mo (at spam folder) — naipadala na ang download links mo.',
              'Check your email (and spam folder) — your download links have been sent.') +
            '<div class="status-actions"><a class="btn btn-primary" href="mailto:clipscarl43@gmail.com">' + t('✉️ Email kami', '✉️ Email us') + '</a></div>');
        }
      })
      .catch(function () {});
  }, 15000);
}
function checkStatus() {
  if (!lastOrderId) { showToast(t('Wala pang order.', 'No order yet.')); return; }
  fetch('/api/orders/' + encodeURIComponent(lastOrderId))
    .then(function (r) { return r.json(); })
    .then(function (o) {
      var label = { pending: t('Hinihintay pa ang approval', 'Waiting for approval'), approved: t('APPROVED ✅', 'APPROVED ✅'), rejected: t('Kailangan ng dagdag na detalye', 'Needs more details') }[o.status] || o.status;
      setStatus(o.status === 'approved' ? 'ok' : (o.status === 'rejected' ? 'err' : 'warn'),
        '<span class="big">' + escapeHtml(o.id) + ' — ' + escapeHtml(label) + '</span>' +
        t('Total: ', 'Total: ') + peso(o.amount));
    })
    .catch(function () { showToast(t('Hindi ma-check ngayon.', 'Cannot check right now.')); });
}

/* ================= GCASH GATEWAY (auto-verify) ================= */
function startGatewayCheckout() {
  if (!lastOrderId) {
    showToast(t('I-send muna ang order mo sa ibaba.', 'Send your order below first.'));
    return;
  }
  var btn = $('gcashCheckoutBtn');
  btn.disabled = true;
  fetch('/api/orders/' + encodeURIComponent(lastOrderId) + '/checkout', { method: 'POST' })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (j.ok && j.url) { window.location.href = j.url; return; }
      btn.disabled = false;
      showToast(j.error || t('Hindi available ngayon.', 'Not available right now.'));
    })
    .catch(function () { btn.disabled = false; showToast(t('Walang koneksyon.', 'Connection problem.')); });
}

/* ================= VFX ================= */
function spawnBurst(x, y) {
  var ring = document.createElement('div');
  ring.className = 'click-ring';
  ring.style.left = x + 'px';
  ring.style.top = y + 'px';
  document.body.appendChild(ring);
  setTimeout(function () { ring.remove(); }, 750);
  for (var i = 0; i < 10; i++) {
    var p = document.createElement('div');
    p.className = 'click-particle';
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    p.style.background = COLORS[Math.floor(Math.random() * COLORS.length)];
    p.style.boxShadow = '0 0 10px ' + p.style.background;
    var angle = (Math.PI * 2 * i) / 10 + Math.random() * 0.5;
    var dist = 42 + Math.random() * 55;
    p.style.setProperty('--dx', (Math.cos(angle) * dist) + 'px');
    p.style.setProperty('--dy', (Math.sin(angle) * dist) + 'px');
    document.body.appendChild(p);
    (function (el) { setTimeout(function () { el.remove(); }, 950); })(p);
  }
}
function confettiBurst(x, y, n) {
  for (var i = 0; i < n; i++) {
    var c = document.createElement('div');
    c.className = 'confetti-bit';
    c.style.left = x + 'px';
    c.style.top = y + 'px';
    c.style.background = COLORS[Math.floor(Math.random() * COLORS.length)];
    c.style.setProperty('--dx', ((Math.random() - 0.5) * 560) + 'px');
    c.style.setProperty('--dy', (180 + Math.random() * 320) + 'px');
    c.style.setProperty('--rot', ((Math.random() - 0.5) * 720) + 'deg');
    var dur = 1200 + Math.random() * 900;
    c.style.animationDuration = dur + 'ms';
    document.body.appendChild(c);
    (function (el, d) { setTimeout(function () { el.remove(); }, d + 100); })(c, dur);
  }
}
var lastTapAt = 0, lastTapX = 0, lastTapY = 0;
function tapHandler(e) {
  var x = e.clientX, y = e.clientY;
  if ((x == null) && e.touches && e.touches[0]) { x = e.touches[0].clientX; y = e.touches[0].clientY; }
  if (x == null) return;
  var now = Date.now();
  if (now - lastTapAt < 400 && Math.abs(x - lastTapX) < 60 && Math.abs(y - lastTapY) < 60) return;
  lastTapAt = now; lastTapX = x; lastTapY = y;
  try { spawnBurst(x, y); } catch (err) {}
}

/* ================= BACKGROUND PARTICLES ================= */
(function () {
  var canvas = $('bgCanvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  var W, H, parts = [], running = true;
  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  function init() {
    parts = [];
    var count = Math.min(window.innerWidth < 640 ? 34 : 60, Math.floor(W * H / 22000));
    for (var i = 0; i < count; i++) {
      parts.push({
        x: Math.random() * W, y: Math.random() * H,
        r: 1 + Math.random() * 2.6,
        vx: (Math.random() - 0.5) * 0.35,
        vy: -0.25 - Math.random() * 0.7,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        tw: Math.random() * Math.PI * 2
      });
    }
  }
  function tick() {
    if (!running) return;
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.x += p.vx; p.y += p.vy; p.tw += 0.03;
      if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
      if (p.x < -10) p.x = W + 10;
      if (p.x > W + 10) p.x = -10;
      var alpha = 0.35 + Math.abs(Math.sin(p.tw)) * 0.55;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha * 0.16;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = alpha;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  }
  resize(); init(); tick();
  window.addEventListener('resize', function () { resize(); init(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) running = false;
    else if (!running) { running = true; requestAnimationFrame(tick); }
  });
})();

/* ================= TUTORIAL PLAYER ================= */
(function () {
  var vid = $('tutorialVideo');
  if (!vid) return;
  var box = $('paanoVideoBox');
  var playBtn = $('paanoPlayBtn');
  var muteBtn = $('paanoMuteBtn');
  var fsBtn = $('paanoFsBtn');
  var timeEl = $('paanoTime');
  var prog = $('paanoProgress');
  var bar = $('paanoProgressBar');
  var fallback = $('paanoFallback');
  var SRC = '/tutorial.mp4';

  /* Ipakita lang ang video kung totoong may file.
     Kung wala pa, mananatili ang magandang poster — hindi blangkong kahon. */
  function showVideo() {
    if (fallback) fallback.hidden = true;
    box.classList.add('ready');
  }
  function keepPoster() {
    if (fallback) fallback.hidden = false;
    box.classList.remove('ready');
  }
  vid.addEventListener('error', keepPoster);
  vid.addEventListener('loadedmetadata', function () {
    showVideo();
    timeEl.textContent = '0:00 / ' + fmt(vid.duration);
  });

  fetch(SRC, { method: 'HEAD' }).then(function (r) {
    if (!r.ok || r.status === 204) return keepPoster();
    vid.src = SRC;
  }).catch(keepPoster);

  function fmt(s) {
    s = Math.max(0, Math.floor(s || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function setIcon() { playBtn.textContent = vid.paused ? '▶' : '❚❚'; }
  function toggle() { if (vid.paused) vid.play().catch(function () {}); else vid.pause(); }
  playBtn.addEventListener('click', function (e) { e.stopPropagation(); toggle(); });
  vid.addEventListener('click', toggle);
  vid.addEventListener('play', setIcon);
  vid.addEventListener('pause', setIcon);
  vid.addEventListener('ended', setIcon);
  vid.addEventListener('timeupdate', function () {
    timeEl.textContent = fmt(vid.currentTime) + ' / ' + fmt(vid.duration);
    if (vid.duration) bar.style.width = (vid.currentTime / vid.duration * 100) + '%';
  });
  prog.addEventListener('click', function (e) {
    if (!vid.duration) return;
    var r = prog.getBoundingClientRect();
    vid.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * vid.duration;
  });
  muteBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    vid.muted = !vid.muted;
    muteBtn.textContent = vid.muted ? '🔇' : '🔊';
  });
  fsBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box.requestFullscreen) box.requestFullscreen();
    else if (vid.webkitEnterFullscreen) vid.webkitEnterFullscreen();
  });
  setIcon();
})();

/* ================= SEED / BOOT ================= */
function loadSale() {
  return fetch('/api/sale').then(function (r) { return r.json(); }).then(function (s) {
    SALE.live = !!s.live;
    SALE.alwaysOn = !!s.alwaysOn;
    SALE.countdown = !!s.countdown;
    SALE.msLeft = s.msLeft || 0;
    SALE.gateway = !!s.gateway;
    updateSaleBar();
    var gb = $('gcashCheckoutBtn'), gn = $('gatewayNote');
    if (gb) gb.hidden = !SALE.gateway;
    if (gn) gn.hidden = !SALE.gateway;
    return s;
  }).catch(function () { return null; });
}
function loadProducts() {
  return fetch('/api/products').then(function (r) { return r.json(); }).then(function (list) {
    PRODUCTS = list || [];
    /* Preselect the premium item? No — keep cart empty, but show products. */
    renderProducts();
    renderPaySummary();
    renderCart();
    updateOrderPreview();
  }).catch(function () {
    var grid = $('productGrid');
    if (grid) grid.innerHTML = '<div class="status-card err">Hindi ma-load ang mga produkto. I-refresh ang page.</div>';
  });
}

document.addEventListener('DOMContentLoaded', function () {
  /* I-restore ang piniling wika (TL default) */
  try {
    var saved = localStorage.getItem('carlLang');
    if (saved === 'en' || saved === 'tl') setLang(saved, true);
  } catch (e) {}

  orderCode = generateOrderCode();
  var codeEl = $('orderCodeDisplay');
  if (codeEl) codeEl.textContent = orderCode;

  var fName = $('fName'), fEmail = $('fEmail'), fRef = $('fRef');
  [fName, fEmail, fRef].forEach(function (el) {
    if (el) el.addEventListener('input', updateOrderPreview);
  });

  var inp = $('fReceipt');
  if (inp) {
    inp.addEventListener('change', function () { setReceipt(inp.files && inp.files[0]); });
  }
  var box = $('uploadBox');
  if (box) {
    ['dragenter', 'dragover'].forEach(function (ev) {
      box.addEventListener(ev, function (e) { e.preventDefault(); box.classList.add('dragover'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      box.addEventListener(ev, function (e) { e.preventDefault(); box.classList.remove('dragover'); });
    });
    box.addEventListener('drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) { setReceipt(f); if (inp) { try { inp.files = e.dataTransfer.files; } catch (err) {} } }
    });
  }

  var urlStatus = new URLSearchParams(location.search).get('paid');
  if (urlStatus) {
    lastOrderId = urlStatus;
    setStatus('ok', '<span class="big">💳 Salamat!</span>' + t('Hinihintay namin ang confirmation ng GCash. Automatic kang makakatanggap ng email pag pumasok ang bayad.', 'Waiting for GCash confirmation. You will automatically get an email once the payment lands.') +
      '<div class="status-actions"><button class="btn" onclick="checkStatus()">' + t('🔍 Tingnan ang status', '🔍 Check status') + '</button></div>');
    startStatusPolling();
  }

  loadSale().then(startSaleClock);
  loadProducts();

  /* mobile sticky buy bar */
  var mbar = $('mobileBuy');
  var target = $('bumili');
  if (mbar && target) {
    var visible = false;
    var check = function () {
      var r = target.getBoundingClientRect();
      var show = window.scrollY > 520 && !(r.top < window.innerHeight * 0.7 && r.bottom > 0);
      if (show !== visible) {
        visible = show;
        mbar.style.transform = show ? 'translateY(0)' : 'translateY(110%)';
        mbar.style.opacity = show ? '1' : '0';
      }
    };
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    check();
  }

  /* sukatin ang nav height (para tama ang scroll offset) */
  (function syncNav() {
    var nav = document.querySelector('nav');
    if (!nav) return;
    var apply = function () {
      document.documentElement.style.setProperty('--nav-h', nav.offsetHeight + 'px');
    };
    apply();
    window.addEventListener('resize', apply);
    window.addEventListener('load', apply);
    if (window.ResizeObserver) new ResizeObserver(apply).observe(nav);
  })();

  document.addEventListener('pointerdown', tapHandler);
});
