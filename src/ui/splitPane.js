/**
 * Draggable resizable split-screen divider with localStorage persistence
 * and keyboard accessibility.
 */

const STORAGE_KEY = 'markslide:splitRatio';

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function initSplitPane({
  containerEl,
  leftEl,
  dividerEl,
  rightEl,
  minRatio = 0.25,
  maxRatio = 0.75,
  defaultRatio = 0.46,
}) {
  let ratio = defaultRatio;

  try {
    const saved = parseFloat(localStorage.getItem(STORAGE_KEY));
    if (Number.isFinite(saved)) {
      ratio = clamp(saved, minRatio, maxRatio);
    }
  } catch {
    // Ignore storage access errors
  }

  const desktopMedia =
    typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 768px)') : null;

  function applyRatio(nextRatio) {
    ratio = clamp(nextRatio, minRatio, maxRatio);
    const isDesktop = desktopMedia ? desktopMedia.matches : window.innerWidth >= 768;
    if (isDesktop) {
      const pct = (ratio * 100).toFixed(2);
      leftEl.style.flex = `0 0 ${pct}%`;
      rightEl.style.flex = '1 1 0%';
    } else {
      leftEl.style.flex = '';
      rightEl.style.flex = '';
    }
    dividerEl.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  }

  function persistRatio() {
    try {
      localStorage.setItem(STORAGE_KEY, ratio.toFixed(4));
    } catch {
      // Ignore storage access errors
    }
  }

  let isDragging = false;

  function onPointerDown(event) {
    if (event.button !== 0) return;
    isDragging = true;
    dividerEl.dataset.dragging = 'true';
    dividerEl.setPointerCapture?.(event.pointerId);
    document.body.style.cursor = 'col-resize';
  }

  function onPointerMove(event) {
    if (!isDragging) return;
    const rect = containerEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    applyRatio((event.clientX - rect.left) / rect.width);
  }

  function onPointerUp(event) {
    if (!isDragging) return;
    isDragging = false;
    delete dividerEl.dataset.dragging;
    dividerEl.releasePointerCapture?.(event.pointerId);
    document.body.style.cursor = '';
    persistRatio();
  }

  function onKeyDown(event) {
    const step = event.shiftKey ? 0.05 : 0.02;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      applyRatio(ratio - step);
      persistRatio();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      applyRatio(ratio + step);
      persistRatio();
    } else if (event.key === 'Home') {
      event.preventDefault();
      applyRatio(minRatio);
      persistRatio();
    } else if (event.key === 'End') {
      event.preventDefault();
      applyRatio(maxRatio);
      persistRatio();
    }
  }

  dividerEl.setAttribute('role', 'separator');
  dividerEl.setAttribute('aria-orientation', 'vertical');
  dividerEl.setAttribute('aria-valuemin', String(Math.round(minRatio * 100)));
  dividerEl.setAttribute('aria-valuemax', String(Math.round(maxRatio * 100)));
  dividerEl.tabIndex = 0;

  applyRatio(ratio);

  function handleMediaChange() {
    applyRatio(ratio);
  }

  desktopMedia?.addEventListener?.('change', handleMediaChange);
  dividerEl.addEventListener('pointerdown', onPointerDown);
  dividerEl.addEventListener('pointermove', onPointerMove);
  dividerEl.addEventListener('pointerup', onPointerUp);
  dividerEl.addEventListener('pointercancel', onPointerUp);
  dividerEl.addEventListener('keydown', onKeyDown);

  return {
    destroy() {
      desktopMedia?.removeEventListener?.('change', handleMediaChange);
      dividerEl.removeEventListener('pointerdown', onPointerDown);
      dividerEl.removeEventListener('pointermove', onPointerMove);
      dividerEl.removeEventListener('pointerup', onPointerUp);
      dividerEl.removeEventListener('pointercancel', onPointerUp);
      dividerEl.removeEventListener('keydown', onKeyDown);
    },
  };
}
