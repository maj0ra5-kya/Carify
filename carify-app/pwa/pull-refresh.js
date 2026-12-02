// Trascina verso il basso per aggiornare: l'app installata dalla Home (iPhone, Android) non ha il gesto del browser.
// Funziona quando la pagina sotto il dito è già in cima; non si attiva nei moduli, per non perdere ciò che si sta scrivendo.
(function () {
  var standalone = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  var test = false;
  try { test = sessionStorage.getItem('carify-ptr-test') === '1'; } catch (e) {}
  if (!(standalone || test) || !('ontouchstart' in window)) return;

  var THRESHOLD = 72; // distanza (dopo la resistenza) per aggiornare
  var MAX = 110;
  // pagine con moduli o finestre sopra: niente aggiornamento col gesto
  var BLOCKED = /^\/(nuovo|veicolo-form|profilo-modifica|login|benvenuto)(\/|$)/;

  var el, arrow, label;
  function build() {
    el = document.createElement('div');
    el.id = 'ptr';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<div class="ptr-pill"><svg class="ptr-arrow" viewBox="0 0 24 24" width="18" height="18"><path d="M12 4v13m0 0-5.5-5.5M12 17l5.5-5.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '<span class="ptr-label">Trascina per aggiornare</span></div>';
    var css = document.createElement('style');
    css.textContent =
      '#ptr{position:fixed;left:0;right:0;top:calc(env(safe-area-inset-top,0px) + 6px);z-index:9999;display:flex;justify-content:center;pointer-events:none;opacity:0;transform:translateY(-60px)}' +
      '#ptr .ptr-pill{display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;background:#232020;border:1px solid #2D2929;color:#FAF7F7;font:600 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.45)}' +
      '#ptr .ptr-arrow{color:#FF4571;transition:transform .18s ease}' +
      '#ptr.ready .ptr-arrow{transform:rotate(180deg)}' +
      '#ptr.loading .ptr-arrow{animation:ptr-spin .8s linear infinite}' +
      '#ptr.settle{transition:transform .22s ease,opacity .22s ease}' +
      '@keyframes ptr-spin{to{transform:rotate(360deg)}}';
    document.head.appendChild(css);
    document.body.appendChild(el);
    arrow = el.querySelector('.ptr-arrow');
    label = el.querySelector('.ptr-label');
  }

  function scrollableParent(node) {
    for (var n = node; n && n !== document.body && n.nodeType === 1; n = n.parentNode) {
      var oy = getComputedStyle(n).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n;
    }
    return null;
  }

  var startY = 0, startX = 0, pulling = false, armed = false, dist = 0, busy = false, scroller = null;

  function show(d) {
    var ready = d >= THRESHOLD;
    el.classList.remove('settle');
    el.classList.toggle('ready', ready);
    el.style.opacity = String(Math.min(1, d / 40));
    el.style.transform = 'translateY(' + (Math.min(d, MAX) - 60) + 'px)';
    label.textContent = ready ? 'Rilascia per aggiornare' : 'Trascina per aggiornare';
  }
  function hide() {
    el.classList.add('settle');
    el.classList.remove('ready');
    el.style.opacity = '0';
    el.style.transform = 'translateY(-60px)';
  }

  addEventListener('touchstart', function (e) {
    if (busy || e.touches.length !== 1 || BLOCKED.test(location.pathname)) return;
    var a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return;
    if (document.getElementById('vp-debug')) return;
    scroller = scrollableParent(e.target);
    if (scroller && scroller.scrollTop > 0) return;
    if (!el) build();
    startY = e.touches[0].clientY;
    startX = e.touches[0].clientX;
    armed = true;
    pulling = false;
    dist = 0;
  }, { passive: true });

  addEventListener('touchmove', function (e) {
    if (!armed) return;
    var dy = e.touches[0].clientY - startY;
    var dx = e.touches[0].clientX - startX;
    if (!pulling) {
      // solo un trascinamento verticale verso il basso, partendo dalla cima
      if (Math.abs(dx) > Math.abs(dy) || dy < 8 || (scroller && scroller.scrollTop > 0)) {
        if (Math.abs(dx) > 10 || dy < -8) armed = false;
        return;
      }
      pulling = true;
    }
    dist = Math.max(0, dy - 8) * 0.55; // resistenza, come il gesto di Safari
    show(dist);
  }, { passive: true });

  function end() {
    if (!armed) return;
    armed = false;
    if (!pulling) return;
    pulling = false;
    if (dist < THRESHOLD) return hide();
    busy = true;
    el.classList.remove('ready');
    el.classList.add('settle', 'loading');
    el.style.transform = 'translateY(' + (THRESHOLD - 60) + 'px)';
    label.textContent = 'Aggiornamento…';
    if (navigator.vibrate) navigator.vibrate(10);
    // cerca prima una nuova versione dell'app (al massimo 1,5 secondi), poi ricarica
    var reload = function () { location.reload(); };
    var done = false;
    var go = function () { if (!done) { done = true; reload(); } };
    setTimeout(go, 1500);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then(function (r) { return r && r.update(); }).then(go, go);
    } else go();
  }
  addEventListener('touchend', end, { passive: true });
  addEventListener('touchcancel', function () { armed = false; pulling = false; if (el) hide(); }, { passive: true });
})();
