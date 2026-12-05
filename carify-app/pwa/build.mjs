// Costruisce Carify come PWA (app installabile dal browser, anche offline) nella cartella web-build/.
// Uso: npm run pwa:build (poi npm run pwa:serve per provarla su http://localhost:8095) · npm run deploy la pubblica su Vercel
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..');
const out = join(root, 'web-build');
const BG = '#060606';

rmSync(out, { recursive: true, force: true });
execSync(`npx expo export --platform web --output-dir web-build`, { cwd: root, stdio: 'inherit' });

// icone e manifest
// Vercel (come Firebase) non pubblica le cartelle chiamate node_modules: Expo ci mette i font delle icone.
// Si spostano in assets/vendor e si aggiornano i riferimenti nel codice dell'app.
if (existsSync(join(out, 'assets', 'node_modules'))) {
  renameSync(join(out, 'assets', 'node_modules'), join(out, 'assets', 'vendor'));
  const jsDir = join(out, '_expo', 'static', 'js', 'web');
  // i file modificati cambiano anche nome (l'impronta nel nome dice ai browser che il contenuto è nuovo)
  const renamed = new Map();
  for (const f of readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
    const p = join(jsDir, f);
    const src = readFileSync(p, 'utf8');
    if (!src.includes('/assets/node_modules/')) continue;
    const fixed = src.split('/assets/node_modules/').join('/assets/vendor/');
    const name = f.replace(/\.js$/, `-${createHash('sha256').update(fixed).digest('hex').slice(0, 8)}.js`);
    writeFileSync(join(jsDir, name), fixed);
    rmSync(p);
    renamed.set(f, name);
  }
  const fixRefs = (p) => {
    let src = readFileSync(p, 'utf8');
    let changed = false;
    for (const [from, to] of renamed) {
      if (src.includes(from)) {
        src = src.split(from).join(to);
        changed = true;
      }
    }
    if (changed) writeFileSync(p, src);
  };
  fixRefs(join(out, 'index.html'));
  for (const f of readdirSync(jsDir).filter((n) => n.endsWith('.js'))) fixRefs(join(jsDir, f));
}

cpSync(join(here, 'icons'), join(out, 'icons'), { recursive: true });
// pagine statiche fuori dall'app (es. /privacy.html, richiesta da Google per l'accesso con Google)
cpSync(join(here, 'pages'), out, { recursive: true });
const manifest = {
  id: '/',
  name: 'Carify',
  short_name: 'Carify',
  description: 'Il libretto digitale dei tuoi veicoli: spese, scadenze e manutenzioni.',
  lang: 'it',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  display_override: ['window-controls-overlay', 'standalone'],
  orientation: 'any',
  background_color: BG,
  theme_color: BG,
  categories: ['productivity', 'utilities', 'lifestyle'],
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    { name: 'Nuova spesa', url: '/nuovo?tab=spesa', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    { name: 'Scadenze', url: '/scadenze', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
  ],
};
writeFileSync(join(out, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

// index.html: lingua, tag per l'installazione, sfondo scuro subito, registrazione del service worker
const indexPath = join(out, 'index.html');
let html = readFileSync(indexPath, 'utf8');
html = html
  .replace('<html lang="en">', '<html lang="it">')
  .replace(/<meta name="viewport"[^>]*\/>/, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />')
  .replace('<meta httpEquiv="X-UA-Compatible" content="IE=edge" />', '')
  .replace(/<link rel="icon" href="\/favicon.ico"\/>/, '')
  .replace(
    '</head>',
    `  <meta name="description" content="${manifest.description}" />
    <meta name="theme-color" content="${BG}" />
    <meta name="color-scheme" content="dark" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Carify" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="icon" href="/favicon.ico" sizes="any" />
    <link rel="icon" href="/icons/favicon-32.png" type="image/png" sizes="32x32" />
    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
    <style>
      html, body { background: ${BG}; color-scheme: dark; overscroll-behavior: none; }
      /* app installata su iPhone: WebKit (bug 301108, iOS 26) sbaglia 100% / 100dvh / 100lvh a seconda dei casi
         (fascia nera in fondo, o barra delle schede tagliata). L'app è fissata ai bordi della finestra visibile
         e il documento non può scorrere, così non dipende da quelle altezze. */
      html.ios-app { min-height: min(100lvh, calc(100% + env(safe-area-inset-top, 0px))); overflow: hidden; }
      html.ios-app body { height: 100%; overflow: hidden; }
      html.ios-app #root { position: fixed; inset: 0; width: auto; height: auto; }
      #vp-debug { position: fixed; left: 8px; right: 8px; top: 50%; transform: translateY(-50%); z-index: 99999; padding: 12px;
        background: rgba(20, 18, 18, .96); color: #faf7f7; border: 1px solid #ff4571; border-radius: 12px;
        font: 12px/1.45 ui-monospace, Menlo, monospace; white-space: pre-wrap; }
    </style>
    <script>
      (function () {
        var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        var standalone = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
        if (ios && standalone) document.documentElement.classList.add('ios-app');

        // trasloco dal vecchio indirizzo: il codice esce subito dall'indirizzo (e dalla cronologia), l'app lo legge da qui
        try {
          var u = new URL(location.href), code = u.searchParams.get('trasloco');
          if (code) {
            sessionStorage.setItem('carify-trasloco', code);
            u.searchParams.delete('trasloco');
            history.replaceState(null, '', u.pathname + u.search + u.hash);
          }
        } catch (e) {}

        // diagnostica nascosta: 5 tocchi rapidi nell'angolo in alto a sinistra (sul logo) mostrano le misure dello schermo
        var taps = [];
        addEventListener('touchend', function (e) {
          var t = e.changedTouches && e.changedTouches[0];
          if (!t || t.clientX > 90 || t.clientY > 160) return;
          var now = Date.now();
          taps = taps.filter(function (x) { return now - x < 3000; }).concat(now);
          if (taps.length >= 5) { taps = []; showDebug(); }
        }, { passive: true });

        function probe(css) {
          var d = document.createElement('div');
          d.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;' + css;
          document.body.appendChild(d);
          var r = d.getBoundingClientRect(), cs = getComputedStyle(d);
          var out = { h: Math.round(r.height), top: Math.round(r.top), pt: cs.paddingTop, pb: cs.paddingBottom };
          d.remove();
          return out;
        }
        function showDebug() {
          var old = document.getElementById('vp-debug');
          if (old) return old.remove();
          var root = document.getElementById('root').getBoundingClientRect();
          var vv = window.visualViewport;
          var lines = [
            'Carify · misure schermo (tocca per chiudere)',
            'iOS: ' + ((navigator.userAgent.match(/OS (\\d+[_\\d]*)/) || [])[1] || '?').replace(/_/g, '.') + '  standalone: ' + standalone + '  classe: ' + document.documentElement.className,
            'screen: ' + screen.width + 'x' + screen.height + '  dpr ' + devicePixelRatio,
            'inner: ' + innerWidth + 'x' + innerHeight + '  visualViewport: ' + (vv ? Math.round(vv.height) + ' (top ' + Math.round(vv.offsetTop) + ')' : '-'),
            'html: ' + document.documentElement.clientHeight + '  body: ' + document.body.clientHeight + '  scrollY: ' + scrollY,
            '#root: top ' + Math.round(root.top) + ' bottom ' + Math.round(root.bottom) + ' (h ' + Math.round(root.height) + ')',
            'fixed 0..0: h ' + probe('top:0;bottom:0;left:0;width:1px').h,
            '100vh ' + probe('top:0;height:100vh;width:1px').h + '  100lvh ' + probe('top:0;height:100lvh;width:1px').h +
              '  100dvh ' + probe('top:0;height:100dvh;width:1px').h + '  100svh ' + probe('top:0;height:100svh;width:1px').h,
            'safe-area: top ' + probe('top:0;padding-top:env(safe-area-inset-top)').pt + '  bottom ' + probe('top:0;padding-bottom:env(safe-area-inset-bottom)').pb,
          ];
          var box = document.createElement('div');
          box.id = 'vp-debug';
          box.textContent = lines.join('\\n');
          box.onclick = function () { box.remove(); };
          document.body.appendChild(box);
        }
      })();
    </script>
    <script>
${readFileSync(join(here, 'pull-refresh.js'), 'utf8')}
    </script>
    <script>
      if ('serviceWorker' in navigator && location.hostname !== '') {
        addEventListener('load', () => {
          // una nuova versione prende il controllo: ricarica una volta sola (non alla prima installazione)
          const hadController = !!navigator.serviceWorker.controller;
          let reloaded = false;
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (hadController && !reloaded) { reloaded = true; location.reload(); }
          });
          navigator.serviceWorker.register('/sw.js').catch(() => {});
        });
      }
    </script>
  </head>`,
  )
  .replace('You need to enable JavaScript to run this app.', 'Per usare Carify attiva JavaScript.');
writeFileSync(indexPath, html);

// service worker: tutto ciò che serve all'avvio è salvato subito, il resto alla prima richiesta
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const files = walk(out).map((f) => '/' + relative(out, f).split('\\').join('/'));
const precache = files.filter(
  (f) =>
    f === '/index.html' ||
    f === '/manifest.webmanifest' ||
    f === '/favicon.ico' ||
    f.startsWith('/icons/') ||
    f.startsWith('/_expo/') ||
    /MaterialCommunityIcons\.[^/]+\.ttf$/.test(f),
);
const template = readFileSync(join(here, 'sw.template.js'), 'utf8');
const version = createHash('sha256').update(files.join('\n')).update(html).update(template).digest('hex').slice(0, 12);
const sw = template
  .replace('__VERSION__', version)
  .replace('__PRECACHE__', JSON.stringify(precache, null, 2));
writeFileSync(join(out, 'sw.js'), sw);

const kb = precache.reduce((n, f) => n + statSync(join(out, f)).size, 0) / 1024;
console.log(`\nPWA pronta in web-build/ · versione ${version} · ${precache.length} file salvati per l'uso offline (${Math.round(kb)} KB)`);
