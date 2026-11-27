/**
 * Fullscreen presentation controller, Screen Wake Lock integration,
 * CSS full-viewport fallback, and global keyboard shortcut router.
 */

import { renderSlideIntoStage } from './stage.js';

const DIMENSIONS = {
  '16:9': { width: 1280, height: 720 },
  '4:3': { width: 1024, height: 768 },
};

export function isEditableElement(target) {
  if (!target || !(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

export function createPresentationController({
  getState,
  onPrev,
  onNext,
  onFirst,
  onLast,
  onToggleOverview,
  isOverviewOpen,
  onCloseOverview,
  isModalOpen,
  onCloseModal,
  onOpenPresenter,
  onSave,
}) {
  let isPresenting = false;
  let wakeLockSentinel = null;
  let currentRatio = '16:9';
  let lastRenderKey = '';

  const overlayEl = document.createElement('div');
  overlayEl.id = 'presentation-overlay';
  overlayEl.className = 'hidden fixed inset-0 z-50 bg-[#090909] flex flex-col select-none';
  overlayEl.setAttribute('role', 'dialog');
  overlayEl.setAttribute('aria-modal', 'true');
  overlayEl.setAttribute('aria-label', 'Fullscreen presentation');
  overlayEl.tabIndex = -1;

  const wellEl = document.createElement('div');
  wellEl.className = 'relative flex-1 min-h-0 overflow-hidden';

  const stageEl = document.createElement('section');
  stageEl.id = 'fullscreen-slide-stage';
  stageEl.className = 'slide-stage ms-stage-card slide-theme-minimal-light';
  wellEl.append(stageEl);

  const hudBar = document.createElement('div');
  hudBar.className =
    'h-12 px-3 sm:px-5 bg-[#171717]/95 border-t border-white/10 text-white ' +
    'flex items-center justify-between gap-2 sm:gap-3 shrink-0';

  const leftHud = document.createElement('div');
  leftHud.className = 'flex items-center gap-2';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.id = 'fs-prev';
  prevBtn.className =
    'h-8 px-3.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer disabled:opacity-40';
  prevBtn.textContent = '← Prev';

  const counterEl = document.createElement('span');
  counterEl.id = 'fs-counter';
  counterEl.className = 'text-xs font-mono text-white/80 px-2';
  counterEl.textContent = '1 / 1';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.id = 'fs-next';
  nextBtn.className =
    'h-8 px-3.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer disabled:opacity-40';
  nextBtn.textContent = 'Next →';

  leftHud.append(prevBtn, counterEl, nextBtn);

  const rightHud = document.createElement('div');
  rightHud.className = 'flex items-center gap-2';

  const gridBtn = document.createElement('button');
  gridBtn.type = 'button';
  gridBtn.className =
    'hidden sm:inline-flex items-center h-8 px-3.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer';
  gridBtn.textContent = 'Grid (G)';

  const presenterBtn = document.createElement('button');
  presenterBtn.type = 'button';
  presenterBtn.className =
    'hidden sm:inline-flex items-center h-8 px-3.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer';
  presenterBtn.textContent = 'Presenter (P)';

  const exitBtn = document.createElement('button');
  exitBtn.type = 'button';
  exitBtn.id = 'fs-exit';
  exitBtn.className =
    'h-8 px-4 rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-medium cursor-pointer';
  exitBtn.textContent = 'Exit (Esc)';

  rightHud.append(gridBtn, presenterBtn, exitBtn);
  hudBar.append(leftHud, rightHud);
  overlayEl.append(wellEl, hudBar);
  document.body.append(overlayEl);

  function updateScale() {
    if (!isPresenting) return;
    const rect = wellEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dims = DIMENSIONS[currentRatio] || DIMENSIONS['16:9'];
    const pad = rect.width < 640 ? 12 : 24;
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

  async function acquireWakeLock() {
    if (!isPresenting || !('wakeLock' in navigator) || wakeLockSentinel) return;
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener?.('release', () => {
        wakeLockSentinel = null;
      });
    } catch {
      wakeLockSentinel = null;
    }
  }

  async function releaseWakeLock() {
    if (!wakeLockSentinel) return;
    try {
      await wakeLockSentinel.release();
    } catch {
      // Ignore release errors
    } finally {
      wakeLockSentinel = null;
    }
  }

  async function renderCurrent() {
    if (!isPresenting) return;
    const state = getState();
    const slides = state.slides || [];
    const total = slides.length;
    const idx = Math.max(0, Math.min(state.activeSlideIndex || 0, Math.max(0, total - 1)));
    const slide = slides[idx] || null;

    currentRatio = state.config?.ratio === '4:3' ? '4:3' : '16:9';
    counterEl.textContent = total > 0 ? `${idx + 1} / ${total}` : '0 / 0';
    prevBtn.disabled = idx <= 0;
    nextBtn.disabled = idx >= total - 1;

    const renderKey = `${idx}:${slide?.hash || 'empty'}:${state.config?.ratio}:${state.config?.paginate}:${state.config?.transition}`;
    if (renderKey !== lastRenderKey) {
      lastRenderKey = renderKey;
      await renderSlideIntoStage(stageEl, slide, state.config, total);
      updateScale();
    }
  }

  async function enter() {
    if (isPresenting) return;
    isPresenting = true;
    lastRenderKey = '';

    // Blur any active editor textarea so presentation hotkeys work immediately
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    overlayEl.classList.remove('hidden');
    overlayEl.dataset.active = 'true';
    await renderCurrent();
    updateScale();
    overlayEl.focus({ preventScroll: true });

    if (typeof overlayEl.requestFullscreen === 'function') {
      try {
        await overlayEl.requestFullscreen();
      } catch {
        // Graceful fallback: CSS fixed inset-0 overlay remains active
      }
    }

    await acquireWakeLock();
  }

  async function exit() {
    if (!isPresenting) return;
    isPresenting = false;
    delete overlayEl.dataset.active;
    overlayEl.classList.add('hidden');

    if (document.fullscreenElement === overlayEl && typeof document.exitFullscreen === 'function') {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore exit errors
      }
    }

    await releaseWakeLock();
  }

  function toggle() {
    if (isPresenting) return exit();
    return enter();
  }

  function handleFullscreenChange() {
    if (isPresenting && !document.fullscreenElement) {
      // User exited native fullscreen via browser Escape key
      isPresenting = false;
      delete overlayEl.dataset.active;
      overlayEl.classList.add('hidden');
      releaseWakeLock();
    } else if (isPresenting) {
      scheduleScale();
    }
  }

  function handleVisibilityChange() {
    if (isPresenting && document.visibilityState === 'visible') {
      acquireWakeLock();
    }
  }

  function handleGlobalKeyDown(event) {
    if (event.defaultPrevented) return;

    // Ctrl/Cmd + S always saves immediately
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      onSave?.();
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === 'Escape') {
      if (isModalOpen?.()) {
        event.preventDefault();
        onCloseModal?.();
        return;
      }
      if (isOverviewOpen?.()) {
        event.preventDefault();
        onCloseOverview?.();
        return;
      }
      if (isPresenting) {
        event.preventDefault();
        exit();
        return;
      }
      return;
    }

    // Critical Rule: never hijack typing when focus is inside editor, inputs, selects, or editable areas
    if (isEditableElement(event.target) || isModalOpen?.()) return;

    const key = event.key;
    const lower = key.toLowerCase();

    if (lower === 'f') {
      event.preventDefault();
      toggle();
      return;
    }

    if (lower === 'p') {
      event.preventDefault();
      onOpenPresenter?.();
      return;
    }

    if (lower === 'g' || lower === 'o') {
      event.preventDefault();
      onToggleOverview?.();
      return;
    }

    if (isOverviewOpen?.()) return;

    if (key === 'ArrowRight' || key === 'ArrowDown' || key === ' ' || key === 'PageDown') {
      event.preventDefault();
      onNext?.();
    } else if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp') {
      event.preventDefault();
      onPrev?.();
    } else if (key === 'Home') {
      event.preventDefault();
      onFirst?.();
    } else if (key === 'End') {
      event.preventDefault();
      onLast?.();
    }
  }

  prevBtn.addEventListener('click', () => onPrev?.());
  nextBtn.addEventListener('click', () => onNext?.());
  gridBtn.addEventListener('click', () => onToggleOverview?.());
  presenterBtn.addEventListener('click', () => onOpenPresenter?.());
  exitBtn.addEventListener('click', () => exit());

  let fsTouchX = null;
  let fsTouchY = null;
  wellEl.addEventListener(
    'touchstart',
    (e) => {
      fsTouchX = e.changedTouches[0]?.clientX ?? null;
      fsTouchY = e.changedTouches[0]?.clientY ?? null;
    },
    { passive: true }
  );
  wellEl.addEventListener(
    'touchend',
    (e) => {
      if (!isPresenting || fsTouchX === null || fsTouchY === null) return;
      const dx = (e.changedTouches[0]?.clientX ?? fsTouchX) - fsTouchX;
      const dy = (e.changedTouches[0]?.clientY ?? fsTouchY) - fsTouchY;
      fsTouchX = null;
      fsTouchY = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) onNext?.();
        else onPrev?.();
      }
    },
    { passive: true }
  );

  document.addEventListener('fullscreenchange', handleFullscreenChange);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('keydown', handleGlobalKeyDown);

  return {
    enter,
    exit,
    toggle,
    isActive: () => isPresenting,
    update: renderCurrent,
    destroy() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      else window.removeEventListener('resize', scheduleScale);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('keydown', handleGlobalKeyDown);
      releaseWakeLock();
      overlayEl.remove();
    },
  };
}
