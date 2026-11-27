/**
 * Deterministic fixed-canvas slide renderer (`1280x720` or `1024x768`)
 * scaled proportionally via `ResizeObserver` (`translate(-50%, -50%) scale(...)`).
 */

import {
  ASSET_URI_PREFIX,
  resolveAssetToObjectUrl,
  resolveAssetUrlsInElement,
} from '../storage/assetManager.js';

const DIMENSIONS = {
  '16:9': { width: 1280, height: 720 },
  '4:3': { width: 1024, height: 768 },
};

/**
 * Automatically arrange `layout: image-right` slides into two columns when `::right::` wasn't explicit.
 * Operates strictly on already-sanitized DOM nodes.
 * @param {HTMLElement} contentEl
 */
function applyImageRightLayout(contentEl) {
  if (contentEl.querySelector('.slide-columns')) return;

  const images = contentEl.querySelectorAll('img');
  if (images.length === 0) return;

  const targetImg = images[0];
  const imgContainer =
    targetImg.parentElement?.tagName === 'P' && targetImg.parentElement.childNodes.length === 1
      ? targetImg.parentElement
      : targetImg;

  const columns = document.createElement('div');
  columns.className = 'slide-columns';

  const leftCol = document.createElement('div');
  leftCol.className = 'slide-col slide-col-left';

  const rightCol = document.createElement('div');
  rightCol.className = 'slide-col slide-col-right';

  const children = Array.from(contentEl.childNodes);
  for (const node of children) {
    if (node === imgContainer || node.contains(imgContainer)) {
      rightCol.append(node);
    } else {
      leftCol.append(node);
    }
  }

  columns.append(leftCol, rightCol);
  contentEl.append(columns);
}

/**
 * Render a compiled & sanitized slide into a `.slide-stage` element and resolve local assets.
 * Reusable across split-screen preview, fullscreen stage, overview thumbnails, and presenter view.
 *
 * @param {HTMLElement} stageEl
 * @param {object | null} slide
 * @param {object} config
 * @param {number} totalSlides
 */
export async function renderSlideIntoStage(stageEl, slide, config, totalSlides) {
  const ratio = config?.ratio === '4:3' ? '4:3' : '16:9';
  const theme = config?.theme || 'minimal-light';
  const transition = config?.transition || 'fade';

  stageEl.className = `slide-stage ms-stage-card slide-theme-${theme}`;
  if (slide?.directives?.className) {
    stageEl.classList.add(...slide.directives.className.split(/\s+/).filter(Boolean));
  }

  stageEl.dataset.ratio = ratio;
  stageEl.dataset.layout = slide?.directives?.layout || 'default';
  stageEl.dataset.transition = transition;

  stageEl.style.background = '';
  stageEl.style.backgroundColor = '';
  stageEl.style.backgroundImage = '';

  const bg = slide?.directives?.bg;
  if (bg) {
    if (bg.startsWith(ASSET_URI_PREFIX)) {
      const objUrl = await resolveAssetToObjectUrl(bg);
      if (objUrl) {
        stageEl.style.backgroundImage = `url("${objUrl}")`;
      }
    } else {
      stageEl.style.background = bg;
    }
  }

  const contentEl = document.createElement('div');
  contentEl.className = 'slide-content';
  // `slide.html` is pre-sanitized on the Main Thread via DOMPurify in CompilerClient
  contentEl.innerHTML = slide?.html || '';

  if (stageEl.dataset.layout === 'image-right') {
    applyImageRightLayout(contentEl);
  }

  stageEl.replaceChildren(contentEl);

  if (config?.paginate !== false && totalSlides > 0 && slide) {
    const pageBadge = document.createElement('div');
    pageBadge.className = 'slide-pagination';
    pageBadge.textContent = `${slide.index + 1} / ${totalSlides}`;
    stageEl.append(pageBadge);
  }

  await resolveAssetUrlsInElement(stageEl);
}

export function createPreviewStage({ containerEl, onPrev, onNext }) {
  containerEl.classList.add(
    'flex',
    'flex-col',
    'h-full',
    'min-w-0',
    'bg-[var(--color-surface-soft)]'
  );

  const wellEl = document.createElement('div');
  wellEl.id = 'preview-stage-well';
  wellEl.className = 'relative flex-1 min-h-0 overflow-hidden bg-[var(--color-surface-soft)]';

  const stageEl = document.createElement('section');
  stageEl.id = 'preview-slide-stage';
  stageEl.className = 'slide-stage ms-stage-card slide-theme-minimal-light';
  stageEl.setAttribute('aria-label', 'Live slide preview');
  wellEl.append(stageEl);

  const footer = document.createElement('div');
  footer.className =
    'h-11 px-3 sm:px-4 border-t border-[var(--color-hairline)] bg-[var(--color-canvas)] ' +
    'flex items-center justify-center sm:justify-between gap-3 shrink-0';

  const navGroup = document.createElement('div');
  navGroup.className = 'flex items-center gap-2';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'ms-pill-btn ms-pill-btn-secondary !h-7 !px-3 !text-xs';
  prevBtn.textContent = '← Prev';
  prevBtn.setAttribute('aria-label', 'Previous slide');

  const counterEl = document.createElement('span');
  counterEl.id = 'stage-slide-counter';
  counterEl.className = 'text-xs font-mono text-[var(--color-charcoal)] px-2 whitespace-nowrap';
  counterEl.textContent = 'Slide 1 of 1';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'ms-pill-btn ms-pill-btn-secondary !h-7 !px-3 !text-xs';
  nextBtn.textContent = 'Next →';
  nextBtn.setAttribute('aria-label', 'Next slide');

  navGroup.append(prevBtn, counterEl, nextBtn);

  const metaGroup = document.createElement('div');
  metaGroup.className = 'hidden sm:flex items-center gap-2 text-xs text-[var(--color-body)]';

  const ratioTag = document.createElement('span');
  ratioTag.className =
    'px-2.5 py-1 rounded-full bg-[var(--color-surface-soft)] border border-[var(--color-hairline)] font-mono text-[11px]';
  ratioTag.textContent = '1280×720';

  const notesBadge = document.createElement('span');
  notesBadge.className =
    'hidden px-2.5 py-1 rounded-full bg-[var(--color-surface-soft)] border border-[var(--color-hairline)] text-[11px]';
  notesBadge.textContent = 'Speaker notes';

  metaGroup.append(notesBadge, ratioTag);
  footer.append(navGroup, metaGroup);
  containerEl.append(wellEl, footer);

  let currentRatio = '16:9';
  let lastRenderKey = '';

  function updateScale() {
    const rect = wellEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dims = DIMENSIONS[currentRatio] || DIMENSIONS['16:9'];
    const pad = rect.width < 640 ? 16 : 40;
    const availW = Math.max(120, rect.width - pad);
    const availH = Math.max(120, rect.height - pad);
    const scale = Math.min(availW / dims.width, availH / dims.height);
    stageEl.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(5)})`;
  }

  let resizeObserver = null;
  let rafId = null;

  function scheduleScale() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      updateScale();
    });
  }

  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(scheduleScale);
    resizeObserver.observe(wellEl);
  } else {
    window.addEventListener('resize', scheduleScale);
  }

  prevBtn.addEventListener('click', () => onPrev?.());
  nextBtn.addEventListener('click', () => onNext?.());

  let touchStartX = null;
  let touchStartY = null;
  wellEl.addEventListener(
    'touchstart',
    (e) => {
      touchStartX = e.changedTouches[0]?.clientX ?? null;
      touchStartY = e.changedTouches[0]?.clientY ?? null;
    },
    { passive: true }
  );
  wellEl.addEventListener(
    'touchend',
    (e) => {
      if (touchStartX === null || touchStartY === null) return;
      const dx = (e.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
      const dy = (e.changedTouches[0]?.clientY ?? touchStartY) - touchStartY;
      touchStartX = null;
      touchStartY = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) onNext?.();
        else onPrev?.();
      }
    },
    { passive: true }
  );

  return {
    rescale: scheduleScale,
    async update(state) {
      const slides = state.slides || [];
      const total = slides.length;
      const idx = Math.max(0, Math.min(state.activeSlideIndex || 0, Math.max(0, total - 1)));
      const slide = slides[idx] || null;

      currentRatio = state.config?.ratio === '4:3' ? '4:3' : '16:9';
      const dims = DIMENSIONS[currentRatio];
      ratioTag.textContent = `${dims.width}×${dims.height}`;

      counterEl.textContent = total > 0 ? `Slide ${idx + 1} of ${total}` : 'No slides';
      prevBtn.disabled = idx <= 0;
      nextBtn.disabled = idx >= total - 1;

      if (slide?.notes) {
        notesBadge.classList.remove('hidden');
        notesBadge.title = slide.notes;
      } else {
        notesBadge.classList.add('hidden');
      }

      const renderKey = `${idx}:${slide?.hash || 'empty'}:${state.config?.ratio}:${state.config?.paginate}:${state.config?.transition}`;
      if (renderKey !== lastRenderKey) {
        lastRenderKey = renderKey;
        await renderSlideIntoStage(stageEl, slide, state.config, total);
        updateScale();
      }
    },

    destroy() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      else window.removeEventListener('resize', scheduleScale);
    },
  };
}
