/**
 * Slide Overview Grid modal (`G` or `O` shortcut).
 * Renders scaled fixed-ratio thumbnails of all slides; clicking any thumbnail jumps to it.
 */

import { renderSlideIntoStage } from './stage.js';

const DIMENSIONS = {
  '16:9': { width: 1280, height: 720 },
  '4:3': { width: 1024, height: 768 },
};

export function createOverviewGrid({ getState, onSelectSlide }) {
  let isOpen = false;
  let lastRenderSignature = '';

  const modalEl = document.createElement('div');
  modalEl.id = 'overview-modal';
  modalEl.className =
    'hidden fixed inset-0 z-[70] bg-[var(--color-canvas)]/95 backdrop-blur-sm flex flex-col';
  modalEl.setAttribute('role', 'dialog');
  modalEl.setAttribute('aria-modal', 'true');
  modalEl.setAttribute('aria-label', 'Slide overview grid');
  modalEl.tabIndex = -1;

  const header = document.createElement('div');
  header.className =
    'h-14 px-6 border-b border-[var(--color-hairline)] bg-[var(--color-canvas)] ' +
    'flex items-center justify-between gap-4 shrink-0';

  const titleGroup = document.createElement('div');
  titleGroup.className = 'flex items-center gap-3';

  const titleEl = document.createElement('h2');
  titleEl.className = 'text-[15px] font-semibold text-[var(--color-ink)]';
  titleEl.textContent = 'Slide Overview';

  const countPill = document.createElement('span');
  countPill.id = 'overview-slide-count';
  countPill.className =
    'px-2.5 py-1 rounded-full bg-[var(--color-surface-soft)] border border-[var(--color-hairline)] ' +
    'text-xs font-mono text-[var(--color-body)]';
  countPill.textContent = '0 slides';

  titleGroup.append(titleEl, countPill);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'overview-close';
  closeBtn.className = 'ms-pill-btn ms-pill-btn-secondary';
  closeBtn.textContent = 'Close (Esc)';

  header.append(titleGroup, closeBtn);

  const scrollBody = document.createElement('div');
  scrollBody.className = 'flex-1 overflow-y-auto p-6 bg-[var(--color-surface-soft)]';

  const gridEl = document.createElement('div');
  gridEl.id = 'overview-grid';
  gridEl.className =
    'max-w-[1200px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5';

  scrollBody.append(gridEl);
  modalEl.append(header, scrollBody);
  document.body.append(modalEl);

  /** @type {Array<{ boxEl: HTMLElement, stageEl: HTMLElement, ratio: string }>} */
  let thumbEntries = [];
  let resizeObserver = null;
  let rafId = null;

  function scaleAllThumbnails() {
    if (!isOpen) return;
    for (const entry of thumbEntries) {
      const rect = entry.boxEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const dims = DIMENSIONS[entry.ratio] || DIMENSIONS['16:9'];
      const scale = Math.min(rect.width / dims.width, rect.height / dims.height);
      entry.stageEl.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(5)})`;
    }
  }

  function scheduleScale() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      scaleAllThumbnails();
    });
  }

  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(scheduleScale);
    resizeObserver.observe(gridEl);
  } else {
    window.addEventListener('resize', scheduleScale);
  }

  async function render() {
    if (!isOpen) return;
    const state = getState();
    const slides = state.slides || [];
    const config = state.config || {};
    const ratio = config.ratio === '4:3' ? '4:3' : '16:9';
    const activeIdx = state.activeSlideIndex || 0;

    countPill.textContent = `${slides.length} ${slides.length === 1 ? 'slide' : 'slides'}`;

    const signature = `${ratio}:${config.theme}:${config.paginate}:${activeIdx}:${slides.map((s) => s.hash).join(',')}`;
    if (signature === lastRenderSignature) {
      scaleAllThumbnails();
      return;
    }
    lastRenderSignature = signature;

    thumbEntries = [];
    gridEl.replaceChildren();

    const renderTasks = [];

    for (const slide of slides) {
      const isCurrent = slide.index === activeIdx;

      const cardBtn = document.createElement('button');
      cardBtn.type = 'button';
      cardBtn.className =
        'group text-left rounded-[var(--radius-lg)] bg-[var(--color-canvas)] p-3 ' +
        'transition-shadow cursor-pointer flex flex-col gap-2.5 ' +
        (isCurrent
          ? 'border-2 border-[var(--color-primary)] shadow-sm'
          : 'border border-[var(--color-hairline)] hover:border-[var(--color-hairline-strong)]');
      cardBtn.dataset.slideIndex = String(slide.index);
      cardBtn.setAttribute('aria-label', `Jump to slide ${slide.index + 1}`);

      const previewBox = document.createElement('div');
      previewBox.className =
        'relative w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-hairline)] ' +
        'bg-[var(--color-surface-soft)] pointer-events-none';
      previewBox.style.aspectRatio = ratio === '4:3' ? '4 / 3' : '16 / 9';

      const thumbStage = document.createElement('section');
      thumbStage.className = `slide-stage ms-stage-card slide-theme-${config.theme || 'minimal-light'}`;
      previewBox.append(thumbStage);

      const cardMeta = document.createElement('div');
      cardMeta.className = 'flex items-center justify-between gap-2 text-xs';

      const numLabel = document.createElement('span');
      numLabel.className = 'font-mono font-medium text-[var(--color-ink)]';
      numLabel.textContent = `Slide ${slide.index + 1}`;

      const layoutLabel = document.createElement('span');
      layoutLabel.className = 'text-[var(--color-body)] truncate';
      layoutLabel.textContent = slide.notes ? 'Has notes' : slide.directives?.layout || 'default';

      cardMeta.append(numLabel, layoutLabel);
      cardBtn.append(previewBox, cardMeta);

      cardBtn.addEventListener('click', () => {
        onSelectSlide?.(slide.index);
        close();
      });

      gridEl.append(cardBtn);
      thumbEntries.push({ boxEl: previewBox, stageEl: thumbStage, ratio });
      renderTasks.push(
        renderSlideIntoStage(thumbStage, slide, { ...config, transition: 'none' }, slides.length)
      );
    }

    await Promise.all(renderTasks);
    scaleAllThumbnails();
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    lastRenderSignature = '';
    modalEl.classList.remove('hidden');
    modalEl.dataset.open = 'true';
    render();
    modalEl.focus({ preventScroll: true });
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    delete modalEl.dataset.open;
    modalEl.classList.add('hidden');
  }

  function toggle() {
    if (isOpen) close();
    else open();
  }

  closeBtn.addEventListener('click', close);
  scrollBody.addEventListener('click', (event) => {
    if (event.target === scrollBody || event.target === gridEl) {
      close();
    }
  });

  return {
    open,
    close,
    toggle,
    isOpen: () => isOpen,
    update: render,
    destroy() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      else window.removeEventListener('resize', scheduleScale);
      modalEl.remove();
    },
  };
}
