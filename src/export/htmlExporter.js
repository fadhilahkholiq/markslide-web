/**
 * Self-contained single-file HTML presentation exporter.
 * Resolves all `markslide-asset://` references into Base64 Data URIs,
 * inlines slide themes + KaTeX CSS (when math is present), and embeds a ~2 KB player.
 */

import {
  buildExportSlideElement,
  getBaseCss,
  getSelfContainedKatexCss,
  getThemeCss,
  sanitizeExportFilename,
  saveExportBlob,
} from './exportHelpers.js';

function escapeHtmlText(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const PLAYER_CSS = `
*{box-sizing:border-box}
html,body{margin:0;padding:0;height:100%;width:100%;overflow:hidden;background:#090909;font-family:system-ui,-apple-system,sans-serif}
.ms-deck{position:relative;width:100vw;height:100vh;overflow:hidden}
.ms-deck .slide-stage{position:absolute;top:50%;left:50%;display:none;transform-origin:center center;box-shadow:0 20px 50px rgba(0,0,0,.45)}
.ms-deck .slide-stage.active{display:flex}
.ms-hud{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:9999px;background:rgba(23,23,23,.88);border:1px solid rgba(255,255,255,.14);color:#fff;font-size:12px;z-index:20;backdrop-filter:blur(8px)}
.ms-hud button{height:28px;padding:0 12px;border-radius:9999px;border:0;background:rgba(255,255,255,.12);color:#fff;font-size:12px;font-weight:500;cursor:pointer}
.ms-hud button:hover{background:rgba(255,255,255,.22)}
.ms-hud button:disabled{opacity:.4;cursor:default}
.ms-hud .ms-cnt{font-family:ui-monospace,monospace;padding:0 6px;color:rgba(255,255,255,.85)}
@media print{.ms-hud{display:none!important}.ms-deck{height:auto;overflow:visible}.ms-deck .slide-stage{position:relative;top:auto;left:auto;display:flex!important;transform:none!important;box-shadow:none;break-after:page}}
`;

const PLAYER_JS = `(() => {
  const deck = document.querySelector('.ms-deck');
  const slides = Array.from(deck.querySelectorAll('.slide-stage'));
  const prevBtn = document.getElementById('ms-prev');
  const nextBtn = document.getElementById('ms-next');
  const fsBtn = document.getElementById('ms-fs');
  const cnt = document.getElementById('ms-cnt');
  const ratio = deck.dataset.ratio === '4:3' ? '4:3' : '16:9';
  const sw = ratio === '4:3' ? 1024 : 1280;
  const sh = ratio === '4:3' ? 768 : 720;
  let idx = 0;

  function clamp(n) {
    return Math.max(0, Math.min(n, slides.length - 1));
  }

  function readHash() {
    const m = location.hash.match(/^#slide-(\\d+)$/);
    return m ? clamp(parseInt(m[1], 10) - 1) : 0;
  }

  function scale() {
    const r = deck.getBoundingClientRect();
    const s = Math.min(Math.max(120, r.width - 24) / sw, Math.max(120, r.height - 24) / sh);
    const active = slides[idx];
    if (active) active.style.transform = 'translate(-50%,-50%) scale(' + s.toFixed(5) + ')';
  }

  function show(n, updateHash = true) {
    if (!slides.length) return;
    idx = clamp(n);
    slides.forEach((el, i) => el.classList.toggle('active', i === idx));
    cnt.textContent = (idx + 1) + ' / ' + slides.length;
    prevBtn.disabled = idx === 0;
    nextBtn.disabled = idx === slides.length - 1;
    scale();
    if (updateHash) history.replaceState(null, '', '#slide-' + (idx + 1));
  }

  prevBtn.addEventListener('click', () => show(idx - 1));
  nextBtn.addEventListener('click', () => show(idx + 1));
  fsBtn.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.();
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === ' ' || k === 'PageDown') {
      e.preventDefault(); show(idx + 1);
    } else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') {
      e.preventDefault(); show(idx - 1);
    } else if (k === 'Home') {
      e.preventDefault(); show(0);
    } else if (k === 'End') {
      e.preventDefault(); show(slides.length - 1);
    } else if (k.toLowerCase() === 'f') {
      e.preventDefault();
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.();
    }
  });

  let touchX = null;
  deck.addEventListener('touchstart', (e) => { touchX = e.changedTouches[0]?.clientX ?? null; }, { passive: true });
  deck.addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchX) - touchX;
    touchX = null;
    if (Math.abs(dx) > 40) show(dx < 0 ? idx + 1 : idx - 1);
  }, { passive: true });

  window.addEventListener('hashchange', () => show(readHash(), false));
  if (typeof ResizeObserver === 'function') new ResizeObserver(scale).observe(deck);
  else window.addEventListener('resize', scale);
  show(readHash(), false);
})();`;

/**
 * Build standalone HTML document string (also exported for testing/inspection).
 */
export async function buildStandaloneHtml(slides, config) {
  const title = config?.title || 'Markslide Presentation';
  const theme = config?.theme || 'minimal-light';
  const ratio = config?.ratio === '4:3' ? '4:3' : '16:9';

  const slideElements = await Promise.all(
    slides.map((slide) =>
      buildExportSlideElement(slide, config, slides.length, { inlineBase64: true })
    )
  );

  const hasMath = slideElements.some((el) => el.querySelector('.katex'));
  const slidesMarkup = slideElements.map((el) => el.outerHTML).join('\n');

  const combinedCss = [
    getBaseCss(),
    getThemeCss(theme),
    hasMath ? getSelfContainedKatexCss() : '',
    PLAYER_CSS,
  ]
    .filter(Boolean)
    .join('\n')
    .replace(/<\/style>/gi, '<\\/style>');

  const safePlayerJs = PLAYER_JS.replace(/<\/script>/gi, '<\\/script>');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtmlText(title)}</title>
<style>${combinedCss}</style>
</head>
<body>
<main class="ms-deck" data-ratio="${ratio}">
${slidesMarkup}
</main>
<nav class="ms-hud" aria-label="Slide controls">
  <button type="button" id="ms-prev">← Prev</button>
  <span id="ms-cnt" class="ms-cnt">1 / ${slides.length}</span>
  <button type="button" id="ms-next">Next →</button>
  <button type="button" id="ms-fs">Fullscreen</button>
</nav>
<script>${safePlayerJs}</script>
</body>
</html>
`;
}

export async function exportStandaloneHtml(slides, config, { directDownload = false } = {}) {
  const html = await buildStandaloneHtml(slides, config);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const filename = sanitizeExportFilename(config?.title, '.html');
  return saveExportBlob(blob, filename, 'HTML Presentation', 'text/html', '.html', {
    directDownload,
  });
}
