/**
 * Reactive deck state store managing raw Markdown, compiled slides,
 * active slide index, cursor-to-slide sync, and debounced worker compilation.
 */

import { CompilerClient } from './compilerClient.js';
import { DEFAULT_DECK_CONFIG } from './splitter.js';

export function createDeckState({
  client = new CompilerClient(),
  debounceMs = 100,
  initialMarkdown = '',
} = {}) {
  let state = {
    deckId: 'default-deck',
    rawMarkdown: initialMarkdown,
    config: { ...DEFAULT_DECK_CONFIG },
    slides: [],
    activeSlideIndex: 0,
    cursorLine: 1,
    syncScroll: true,
    isCompiling: false,
    lastCompileStats: null,
    compileError: null,
  };

  /** @type {Set<(nextState: typeof state) => void>} */
  const listeners = new Set();
  let debounceTimer = null;
  let pendingResolvers = [];

  function notify() {
    const snapshot = { ...state };
    for (const listener of listeners) {
      listener(snapshot);
    }
  }

  function updateState(patch) {
    state = { ...state, ...patch };
    notify();
  }

  function resolveSlideIndexForLine(slides, line) {
    if (!slides.length) return 0;
    for (let i = 0; i < slides.length; i++) {
      if (line >= slides[i].startLine && line <= slides[i].endLine) {
        return i;
      }
    }
    if (line < slides[0].startLine) return 0;
    return slides.length - 1;
  }

  async function runCompilation(markdown) {
    updateState({ isCompiling: true, compileError: null });
    try {
      const result = await client.compile(markdown);
      if (result.stale) {
        return result;
      }

      const maxIdx = Math.max(0, result.slides.length - 1);
      const nextActive = state.syncScroll
        ? resolveSlideIndexForLine(result.slides, state.cursorLine)
        : Math.min(state.activeSlideIndex, maxIdx);

      updateState({
        config: result.config,
        slides: result.slides,
        activeSlideIndex: nextActive,
        isCompiling: false,
        lastCompileStats: {
          jobId: result.jobId,
          ...result.stats,
        },
        compileError: null,
      });

      return result;
    } catch (error) {
      updateState({
        isCompiling: false,
        compileError: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  function flushResolvers(result, error) {
    const callbacks = pendingResolvers;
    pendingResolvers = [];
    for (const cb of callbacks) {
      if (error) cb.reject(error);
      else cb.resolve(result);
    }
  }

  return {
    getState() {
      return { ...state };
    },

    subscribe(listener, { immediate = false } = {}) {
      listeners.add(listener);
      if (immediate) listener({ ...state });
      return () => listeners.delete(listener);
    },

    setMarkdown(markdown, { immediate = false } = {}) {
      const normalized = String(markdown ?? '');
      state = { ...state, rawMarkdown: normalized };
      notify();

      if (debounceTimer !== null) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }

      if (immediate) {
        return runCompilation(normalized).then(
          (res) => {
            flushResolvers(res, null);
            return res;
          },
          (err) => {
            flushResolvers(null, err);
            throw err;
          }
        );
      }

      return new Promise((resolve, reject) => {
        pendingResolvers.push({ resolve, reject });
        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          runCompilation(state.rawMarkdown).then(
            (res) => flushResolvers(res, null),
            (err) => flushResolvers(null, err)
          );
        }, debounceMs);
      });
    },

    forceCompile() {
      return this.setMarkdown(state.rawMarkdown, { immediate: true });
    },

    setActiveSlide(index) {
      if (!state.slides.length) {
        updateState({ activeSlideIndex: 0 });
        return;
      }
      const clamped = Math.max(0, Math.min(index, state.slides.length - 1));
      if (clamped !== state.activeSlideIndex) {
        updateState({ activeSlideIndex: clamped });
      }
    },

    syncCursorLine(lineNumber) {
      const line = Math.max(1, Number(lineNumber) || 1);
      if (!state.syncScroll || !state.slides.length) {
        if (line !== state.cursorLine) {
          updateState({ cursorLine: line });
        }
        return;
      }

      const targetSlide = resolveSlideIndexForLine(state.slides, line);
      if (line !== state.cursorLine || targetSlide !== state.activeSlideIndex) {
        updateState({
          cursorLine: line,
          activeSlideIndex: targetSlide,
        });
      }
    },

    setSyncScroll(enabled) {
      updateState({ syncScroll: Boolean(enabled) });
    },

    setDeckId(deckId) {
      updateState({ deckId: String(deckId || 'default-deck') });
    },

    destroy() {
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      client.terminate();
      listeners.clear();
    },
  };
}

export const deckState = createDeckState();
