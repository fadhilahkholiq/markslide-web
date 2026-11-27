import './styles/app.css';
import './themes/base.css';
import './themes/minimal-light.css';
import './themes/slate-dark.css';
import './themes/paper-serif.css';
import './themes/terminal.css';

import { sanitizeSlideHtml } from './core/sanitizer.js';
import { getActiveDeckId } from './storage/db.js';
import { revokeAllAssetUrls } from './storage/assetManager.js';
import { createPresenterChannel } from './sync/presenterChannel.js';
import { renderSlideIntoStage } from './ui/stage.js';

const DIMENSIONS = {
  '16:9': { width: 1280, height: 720 },
  '4:3': { width: 1024, height: 768 },
};

function formatDuration(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function bootstrapPresenter() {
  const root = document.getElementById('presenter-app');
  if (!root) return;

  const params = new URLSearchParams(window.location.search);
  const initialDeckId = params.get('deckId') || getActiveDeckId() || 'default-deck';

  const titleEl = document.getElementById('presenter-deck-title');
  const statusEl = document.getElementById('presenter-status');
  const counterEl = document.getElementById('presenter-counter');
  const ratioTagEl = document.getElementById('presenter-ratio-tag');
  const prevBtn = document.getElementById('presenter-prev');
  const nextBtn = document.getElementById('presenter-next');
  const timerEl = document.getElementById('presenter-timer');
  const timerToggleBtn = document.getElementById('presenter-timer-toggle');
  const timerResetBtn = document.getElementById('presenter-timer-reset');

  const currentWellEl = document.getElementById('presenter-current-well');
  const currentStageEl = document.getElementById('presenter-current-stage');
  const nextWellEl = document.getElementById('presenter-next-well');
  const nextStageEl = document.getElementById('presenter-next-stage');
  const nextLabelEl = document.getElementById('presenter-next-label');
  const endNoticeEl = document.getElementById('presenter-end-notice');
  const notesBodyEl = document.getElementById('presenter-notes-body');

  let state = {
    slideIndex: 0,
    slides: [],
    config: {
      title: '',
      theme: 'minimal-light',
      ratio: '16:9',
      paginate: true,
      transition: 'none',
    },
  };

  let elapsedSeconds = 0;
  let timerInterval = null;

  function updateTimerDisplay() {
    timerEl.textContent = formatDuration(elapsedSeconds);
  }

  function startTimer() {
    if (timerInterval !== null) return;
    timerToggleBtn.textContent = 'Pause';
    timerInterval = setInterval(() => {
      elapsedSeconds += 1;
      updateTimerDisplay();
    }, 1000);
  }

  function pauseTimer() {
    if (timerInterval === null) return;
    clearInterval(timerInterval);
    timerInterval = null;
    timerToggleBtn.textContent = 'Resume';
  }

  function resetTimer() {
    pauseTimer();
    elapsedSeconds = 0;
    timerToggleBtn.textContent = 'Start';
    updateTimerDisplay();
  }

  function scaleWell(wellEl, stageEl, ratio) {
    if (!wellEl || !stageEl) return;
    const rect = wellEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dims = DIMENSIONS[ratio] || DIMENSIONS['16:9'];
    const pad = 24;
    const scale = Math.min(
      Math.max(80, rect.width - pad) / dims.width,
      Math.max(80, rect.height - pad) / dims.height
    );
    stageEl.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(5)})`;
  }

  function scaleAll() {
    const ratio = state.config?.ratio === '4:3' ? '4:3' : '16:9';
    scaleWell(currentWellEl, currentStageEl, ratio);
    scaleWell(nextWellEl, nextStageEl, ratio);
  }

  let rafId = null;
  function scheduleScale() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      scaleAll();
    });
  }

  let resizeObserver = null;
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(scheduleScale);
    resizeObserver.observe(currentWellEl);
    resizeObserver.observe(nextWellEl);
  } else {
    window.addEventListener('resize', scheduleScale);
  }

  async function render() {
    const total = state.slides.length;
    const idx = Math.max(0, Math.min(state.slideIndex, Math.max(0, total - 1)));
    const currentSlide = state.slides[idx] || null;
    const nextSlide = idx + 1 < total ? state.slides[idx + 1] : null;
    const renderConfig = { ...state.config, transition: 'none' };

    titleEl.textContent = state.config.title || '';
    ratioTagEl.textContent = state.config.ratio || '16:9';
    counterEl.textContent = total > 0 ? `${idx + 1} / ${total}` : '0 / 0';
    prevBtn.disabled = idx <= 0;
    nextBtn.disabled = idx >= total - 1;

    await renderSlideIntoStage(currentStageEl, currentSlide, renderConfig, total);

    if (nextSlide) {
      nextStageEl.hidden = false;
      endNoticeEl.hidden = true;
      nextLabelEl.textContent = `${idx + 2} / ${total}`;
      await renderSlideIntoStage(nextStageEl, nextSlide, renderConfig, total);
    } else {
      nextStageEl.hidden = true;
      endNoticeEl.hidden = false;
      nextLabelEl.textContent = 'End';
    }

    if (currentSlide?.notes) {
      notesBodyEl.textContent = currentSlide.notes;
      notesBodyEl.classList.remove('text-[var(--color-on-dark-mute)]');
    } else {
      notesBodyEl.textContent = 'No speaker notes for this slide.';
      notesBodyEl.classList.add('text-[var(--color-on-dark-mute)]');
    }

    scaleAll();
    scheduleScale();
  }

  const channel = createPresenterChannel({
    deckId: initialDeckId,
    onMessage(msg) {
      if (msg.type === 'SWITCH_DECK' && msg.nextDeckId) {
        channel.rebind(msg.nextDeckId);
        channel.sendReady();
        return;
      }

      if (msg.type === 'SYNC_STATE') {
        statusEl.textContent = 'Synced';
        const sanitizedSlides = (msg.slides || []).map((slide) => ({
          ...slide,
          html: sanitizeSlideHtml(slide.html || ''),
        }));
        state = {
          slideIndex: Number(msg.slideIndex) || 0,
          slides: sanitizedSlides,
          config: msg.config || state.config,
        };
        render();
      }
    },
  });

  function navigateTo(nextIndex) {
    const total = state.slides.length;
    if (!total) return;
    const clamped = Math.max(0, Math.min(nextIndex, total - 1));
    if (clamped === state.slideIndex) return;
    state.slideIndex = clamped;
    render();
    channel.sendNavigate('goto', clamped);
  }

  prevBtn.addEventListener('click', () => navigateTo(state.slideIndex - 1));
  nextBtn.addEventListener('click', () => navigateTo(state.slideIndex + 1));

  timerToggleBtn.addEventListener('click', () => {
    if (timerInterval !== null) pauseTimer();
    else startTimer();
  });
  timerResetBtn.addEventListener('click', resetTimer);

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (key === 'ArrowRight' || key === 'ArrowDown' || key === ' ' || key === 'PageDown') {
      event.preventDefault();
      navigateTo(state.slideIndex + 1);
    } else if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp') {
      event.preventDefault();
      navigateTo(state.slideIndex - 1);
    } else if (key === 'Home') {
      event.preventDefault();
      navigateTo(0);
    } else if (key === 'End') {
      event.preventDefault();
      navigateTo(Math.max(0, state.slides.length - 1));
    }
  });

  window.addEventListener('pagehide', () => {
    pauseTimer();
    if (rafId !== null) cancelAnimationFrame(rafId);
    if (resizeObserver) resizeObserver.disconnect();
    revokeAllAssetUrls();
    channel.close();
  });

  if (!channel.isSupported()) {
    statusEl.textContent = 'BroadcastChannel unsupported';
  } else {
    channel.sendReady();
  }

  root.dataset.ready = 'phase-4';
}

bootstrapPresenter();
