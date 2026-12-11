/* =========================================================
   CARL CLIPS SKILL — SOUND + TAP EFFECT (mobile-ready)
   ---------------------------------------------------------
   • 6 na tunog: click, hover, pop, success, error, toggle
   • Visual tap effect: ripple + squash animation sa bawat click
   • Mobile: haptic vibrate, 300ms tap delay na tanggal,
     iOS audio unlock, safe-area padding
   • Mute toggle na naka-save sa localStorage
   ========================================================= */
(function () {
  'use strict';

  var BASE = '/sfx/';
  var FILES = {
    click:   'click.mp3',
    hover:   'hover.mp3',
    pop:     'pop.mp3',
    success: 'success.mp3',
    error:   'error.mp3',
    toggle:  'toggle.mp3'
  };
  var VOL = { click: 0.38, hover: 0.14, pop: 0.44, success: 0.48, error: 0.40, toggle: 0.36 };

  var MUTE_KEY = 'ccs_muted';
  var muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) {}

  var pool = {};        /* AudioBuffer kung kaya, kung hindi Audio() */
  var ctx = null;
  var buffers = {};
  var unlocked = false;
  var isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

  /* ---------------- audio context ---------------- */
  function getCtx() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; }
    return ctx;
  }

  function loadBuffers() {
    var c = getCtx();
    if (!c || !c.decodeAudioData) return;
    Object.keys(FILES).forEach(function (k) {
      fetch(BASE + FILES[k]).then(function (r) {
        if (!r.ok) throw 0;
        return r.arrayBuffer();
      }).then(function (ab) {
        return new Promise(function (res) {
          c.decodeAudioData(ab, function (buf) { buffers[k] = buf; res(); }, function () { res(); });
        });
      }).catch(function () {});
    });
  }

  /* fallback: plain Audio elements */
  function preloadFallback() {
    Object.keys(FILES).forEach(function (k) {
      var a = new Audio(BASE + FILES[k]);
      a.preload = 'auto';
      pool[k] = a;
    });
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    var c = getCtx();
    if (c && c.state === 'suspended') c.resume().catch(function () {});
  }

  function play(name, opts) {
    if (muted) return;
    var vol = (opts && opts.volume != null) ? opts.volume : (VOL[name] || 0.35);
    var c = getCtx();

    /* WebAudio path (low latency, overlapping sounds) */
    if (c && buffers[name]) {
      try {
        if (c.state === 'suspended') c.resume().catch(function () {});
        var src = c.createBufferSource();
        var g = c.createGain();
        src.buffer = buffers[name];
        g.gain.value = vol;
        src.connect(g); g.connect(c.destination);
        src.start(0);
        return;
      } catch (e) { /* fall through */ }
    }
    /* fallback */
    var a = pool[name];
    if (!a) return;
    try {
      var node = a.cloneNode();
      node.volume = vol;
      var pr = node.play();
      if (pr && pr.catch) pr.catch(function () {});
    } catch (e) {}
  }

  /* ---------------- haptic ---------------- */
  function haptic(ms) {
    if (!isTouch) return;
    if (navigator.vibrate) {
      try { navigator.vibrate(ms || 8); } catch (e) {}
    }
  }

  /* ---------------- ripple / tap effect ---------------- */
  var rippleLayer = null;
  function ensureLayer() {
    if (rippleLayer) return rippleLayer;
    rippleLayer = document.createElement('div');
    rippleLayer.className = 'ccs-ripple-layer';
    rippleLayer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(rippleLayer);
    return rippleLayer;
  }

  function ripple(x, y, color, size) {
    var layer = ensureLayer();
    var el = document.createElement('span');
    el.className = 'ccs-ripple';
    var sz = size || 64;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.width = sz + 'px';
    el.style.height = sz + 'px';
    if (color) el.style.setProperty('--ccs-ripple-color', color);
    layer.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 640);
  }

  function squash(el) {
    if (!el || !el.classList) return;
    el.classList.add('ccs-squash');
    setTimeout(function () { el.classList.remove('ccs-squash'); }, 190);
  }

  function accentOf(el) {
    /* pick ripple color from the element or its accent */
    if (el.classList.contains('product-card')) {
      return el.classList.contains('premium') ? 'rgba(52,211,153,.55)' : 'rgba(255,138,30,.55)';
    }
    if (el.closest && el.closest('.product-card')) return 'rgba(255,138,30,.5)';
    if (el.id === 'submitBtn' || el.classList.contains('btn-buy')) return 'rgba(255,138,30,.6)';
    return 'rgba(255,255,255,.32)';
  }

  /* ---------------- listeners ---------------- */
  var TARGETS = 'button, a, .product-card, .mini-btn, .tab, [role="button"], .p-buy, .btn';

  function pointOf(e, el) {
    var r = el.getBoundingClientRect();
    var x, y;
    if (e.touches && e.touches[0]) { x = e.touches[0].clientX; y = e.touches[0].clientY; }
    else if (e.changedTouches && e.changedTouches[0]) { x = e.changedTouches[0].clientX; y = e.changedTouches[0].clientY; }
    else { x = e.clientX; y = e.clientY; }
    if (!x || !y) { x = r.left + r.width / 2; y = r.top + r.height / 2; }
    return { x: x, y: y, r: r };
  }

  function wire() {
    /* ---- CLICK / TAP ---- */
    function onActivate(e) {
      var el = e.target.closest ? e.target.closest(TARGETS) : null;
      if (!el) return;
      if (el.hasAttribute('data-nosound')) return;

      unlock();
      var pt = pointOf(e, el);

      /* sound */
      play('click');
      haptic(9);

      /* effect */
      ripple(pt.x, pt.y, accentOf(el), Math.max(48, Math.min(pt.r.width, 130)));
      squash(el);
      el.classList.add('ccs-pressed');
      setTimeout(function () { el.classList.remove('ccs-pressed'); }, 180);

      /* extra sounds */
      if (el.classList.contains('product-card')) {
        play('pop', { volume: 0.46 });
        haptic(14);
      }
      if (el.id === 'submitBtn' || el.classList.contains('btn-buy') || el.classList.contains('p-buy')) {
        play('pop', { volume: 0.52 });
        haptic(16);
      }
      if (el.id === 'sfxToggle') play('toggle');
    }

    document.addEventListener('click', onActivate, true);

    /* ---- HOVER (desktop only) ---- */
    if (!isTouch) {
      var lastHover = 0;
      document.addEventListener('mouseover', function (e) {
        var el = e.target.closest ? e.target.closest('button, .product-card, a.btn, .tab') : null;
        if (!el) return;
        var now = Date.now();
        if (now - lastHover < 90) return;
        lastHover = now;
        unlock();
        play('hover');
      }, true);
    }

    /* ---- touch feedback: no 300ms delay, no ghost highlight ---- */
    document.addEventListener('touchstart', function (e) {
      unlock();
      var el = e.target.closest ? e.target.closest(TARGETS) : null;
      if (!el) return;
      el.classList.add('ccs-touching');
    }, { passive: true, capture: true });

    document.addEventListener('touchend', function (e) {
      var el = e.target.closest ? e.target.closest(TARGETS) : null;
      if (el) el.classList.remove('ccs-touching');
    }, { passive: true, capture: true });

    /* ---- app events ---- */
    document.addEventListener('ccs:success', function () { play('success'); haptic([18, 40, 22]); });
    document.addEventListener('ccs:error', function () { play('error'); haptic([28, 50, 28]); });
  }

  /* ---------------- mute toggle ---------------- */
  function applyMuteUI() {
    var b = document.getElementById('sfxToggle');
    if (!b) return;
    b.textContent = muted ? '\uD83D\uDD07' : '\uD83D\uDD0A';
    b.setAttribute('aria-label', muted ? 'I-on ang tunog' : 'I-mute ang tunog');
    b.setAttribute('aria-pressed', muted ? 'true' : 'false');
    b.classList.toggle('muted', muted);
  }

  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) {}
    applyMuteUI();
    if (!muted) play('toggle');
    haptic(12);
  }

  /* ---------------- welcome voice ---------------- */
  function welcome() {
    if (muted) return;
    var SEEN = 'ccs_welcomed';
    try { if (sessionStorage.getItem(SEEN) === '1') return; } catch (e) {}

    var v = new Audio(BASE + 'welcome.mp3');
    v.volume = 0.5;
    var pr = v.play();
    if (pr && pr.catch) {
      pr.catch(function () {
        var once = function () {
          document.removeEventListener('pointerdown', once, true);
          try { v.play(); } catch (e) {}
        };
        document.addEventListener('pointerdown', once, true);
      });
    }
    try { sessionStorage.setItem(SEEN, '1'); } catch (e) {}
  }

  /* ---------------- mobile niceties ---------------- */
  function mobileSetup() {
    /* 1) remove 300ms tap delay + double-tap zoom on controls only */
    var st = document.createElement('style');
    st.textContent =
      'button,a,.product-card,.mini-btn,.tab,[role="button"]{' +
      '  touch-action:manipulation;-webkit-tap-highlight-color:transparent}' +
      'html{-webkit-text-size-adjust:100%}' +
      '.ccs-touching{transform:scale(.975)!important}' +
      '@media (hover:none){.ccs-hoverable:hover{transform:none!important}}';
    document.head.appendChild(st);

    /* 2) iOS viewport fix for 100vh sections */
    var setVH = function () {
      document.documentElement.style.setProperty('--vh', (window.innerHeight * 0.01) + 'px');
    };
    setVH();
    window.addEventListener('resize', setVH);
    window.addEventListener('orientationchange', function () { setTimeout(setVH, 120); });
  }

  /* ---------------- boot ---------------- */
  function boot() {
    var c = getCtx();
    if (c) loadBuffers();
    else preloadFallback();

    wire();
    mobileSetup();
    applyMuteUI();

    var btn = document.getElementById('sfxToggle');
    if (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        unlock();
        toggleMute();
      });
    }

    ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
      document.addEventListener(ev, unlock, { once: true, capture: true, passive: true });
    });

    if (document.getElementById('hero')) setTimeout(welcome, 900);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  document.addEventListener('ccs:play', function (e) {
    if (e.detail && e.detail.name) play(e.detail.name);
  });

  window.CCS_SFX = { play: play, toggleMute: toggleMute, isMuted: function () { return muted; }, unlock: unlock };
})();
