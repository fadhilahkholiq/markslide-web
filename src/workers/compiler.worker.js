/**
 * Off-main-thread slide compilation worker.
 * Runs fence-aware splitting, directive extraction, per-slide FNV-1a caching,
 * markdown-it + KaTeX rendering, and lazy-loaded Shiki Oniguruma WASM highlighting.
 */

import MarkdownIt from 'markdown-it';
import markdownItFootnote from 'markdown-it-footnote';
import markdownItTaskLists from 'markdown-it-task-lists';
import katex from 'katex';
import { createHighlighterCore } from 'shiki/core';
import { createOnigurumaEngine } from 'shiki/engine/oniguruma';
import { bundledLanguages } from 'shiki/langs';

import { splitSlides } from '../core/splitter.js';
import { parseSlideDirectives } from '../core/directives.js';
import { hashSlide } from '../core/hash.js';
import { katexPlugin } from '../core/katexPlugin.js';

const THEME_LOADERS = {
  'github-light': () => import('@shikijs/themes/github-light'),
  'github-dark': () => import('@shikijs/themes/github-dark'),
  'catppuccin-latte': () => import('@shikijs/themes/catppuccin-latte'),
  'vitesse-dark': () => import('@shikijs/themes/vitesse-dark'),
};

const DECK_TO_SHIKI_THEME = {
  'minimal-light': 'github-light',
  'slate-dark': 'github-dark',
  'paper-serif': 'catppuccin-latte',
  'terminal': 'vitesse-dark',
};

const PLAIN_LANGS = new Set(['', 'text', 'plaintext', 'txt']);
const MAX_CACHE_ENTRIES = 500;

/** @type {Map<string, { html: string, notes: string, directives: object }>} */
const slideCache = new Map();

let latestJobId = 0;
let highlighterPromise = null;
let activeShikiTheme = 'github-light';

const loadedThemes = new Set();
const loadedLangs = new Set();
const unsupportedLangs = new Set();
const pendingLoads = new Map();

function getHighlighter() {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterCore({
      themes: [],
      langs: [],
      engine: createOnigurumaEngine(import('shiki/wasm')),
    });
  }
  return highlighterPromise;
}

function normalizeLang(info) {
  if (!info) return '';
  return info.trim().toLowerCase().split(/[\s,{]+/)[0] || '';
}

async function ensureThemeLoaded(themeId) {
  if (loadedThemes.has(themeId)) return;
  const key = `theme:${themeId}`;
  if (pendingLoads.has(key)) return pendingLoads.get(key);

  const loadPromise = (async () => {
    const loader = THEME_LOADERS[themeId] || THEME_LOADERS['github-light'];
    const highlighter = await getHighlighter();
    const mod = await loader();
    await highlighter.loadTheme(mod.default || mod);
    loadedThemes.add(themeId);
  })().finally(() => {
    pendingLoads.delete(key);
  });

  pendingLoads.set(key, loadPromise);
  return loadPromise;
}

async function ensureLanguageLoaded(lang) {
  if (PLAIN_LANGS.has(lang) || loadedLangs.has(lang) || unsupportedLangs.has(lang)) {
    return;
  }

  const key = `lang:${lang}`;
  if (pendingLoads.has(key)) return pendingLoads.get(key);

  const loader = bundledLanguages[lang];
  if (!loader) {
    unsupportedLangs.add(lang);
    return;
  }

  const loadPromise = (async () => {
    try {
      const highlighter = await getHighlighter();
      const mod = await loader();
      await highlighter.loadLanguage(mod.default || mod);
      loadedLangs.add(lang);
    } catch {
      unsupportedLangs.add(lang);
    }
  })().finally(() => {
    pendingLoads.delete(key);
  });

  pendingLoads.set(key, loadPromise);
  return loadPromise;
}

let highlighterRef = null;

function createMarkdownRenderer() {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: false,
    highlight(code, rawLang) {
      const lang = normalizeLang(rawLang);
      if (
        highlighterRef &&
        !PLAIN_LANGS.has(lang) &&
        loadedLangs.has(lang) &&
        loadedThemes.has(activeShikiTheme)
      ) {
        try {
          return highlighterRef.codeToHtml(code, {
            lang,
            theme: activeShikiTheme,
          });
        } catch {
          // Fall through to escaped plain code block
        }
      }

      const escaped = md.utils.escapeHtml(code);
      const langClass = lang ? ` class="language-${md.utils.escapeHtml(lang)}"` : '';
      return `<pre class="shiki-fallback"><code${langClass}>${escaped}</code></pre>`;
    },
  });

  md.use(markdownItFootnote);
  md.use(markdownItTaskLists, { enabled: false, label: true });
  katexPlugin(md, katex);
  return md;
}

const md = createMarkdownRenderer();

function collectFenceLanguages(tokens, langsOut) {
  for (const token of tokens) {
    if (token.type === 'fence') {
      const lang = normalizeLang(token.info);
      if (lang && !PLAIN_LANGS.has(lang)) {
        langsOut.add(lang);
      }
    }
  }
}

function setCachedSlide(hash, entry) {
  if (slideCache.has(hash)) {
    slideCache.delete(hash);
  } else if (slideCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = slideCache.keys().next().value;
    if (oldestKey !== undefined) slideCache.delete(oldestKey);
  }
  slideCache.set(hash, entry);
}

async function compileDeck(jobId, rawMarkdown) {
  const startedAt = performance.now();
  const { config, slides: rawSlides } = splitSlides(rawMarkdown);
  const shikiTheme = DECK_TO_SHIKI_THEME[config.theme] || 'github-light';

  let cacheHits = 0;
  let cacheMisses = 0;

  // Separate cache hits from misses and parse tokens for misses to discover code block languages
  const pendingMisses = [];
  const requestedLangs = new Set();

  const preliminary = rawSlides.map((slide) => {
    const hash = hashSlide(slide.rawMarkdown, config.theme);
    const cached = slideCache.get(hash);
    if (cached) {
      cacheHits += 1;
      // Refresh LRU order
      slideCache.delete(hash);
      slideCache.set(hash, cached);
      return { slide, hash, cached };
    }

    cacheMisses += 1;
    const extracted = parseSlideDirectives(slide.rawMarkdown);
    const leftTokens = md.parse(extracted.markdown, {});
    collectFenceLanguages(leftTokens, requestedLangs);

    const rightTokens =
      extracted.rightMarkdown !== null ? md.parse(extracted.rightMarkdown, {}) : null;
    if (rightTokens) {
      collectFenceLanguages(rightTokens, requestedLangs);
    }

    const miss = { slide, hash, extracted, leftTokens, rightTokens };
    pendingMisses.push(miss);
    return { slide, hash, miss };
  });

  if (pendingMisses.length > 0) {
    highlighterRef = await getHighlighter();
    if (jobId < latestJobId) return null;

    await Promise.all([
      ensureThemeLoaded(shikiTheme),
      ...Array.from(requestedLangs, (lang) => ensureLanguageLoaded(lang)),
    ]);

    if (jobId < latestJobId) return null;
    activeShikiTheme = shikiTheme;
  }

  const compiledSlides = preliminary.map((item) => {
    if (item.cached) {
      return {
        index: item.slide.index,
        hash: item.hash,
        startLine: item.slide.startLine,
        endLine: item.slide.endLine,
        rawMarkdown: item.slide.rawMarkdown,
        html: item.cached.html,
        notes: item.cached.notes,
        directives: item.cached.directives,
      };
    }

    const { slide, hash, miss } = item;
    const { extracted, leftTokens, rightTokens } = miss;

    const leftHtml = md.renderer.render(leftTokens, md.options, {});
    const html =
      rightTokens !== null
        ? `<div class="slide-columns"><div class="slide-col slide-col-left">${leftHtml}</div><div class="slide-col slide-col-right">${md.renderer.render(rightTokens, md.options, {})}</div></div>`
        : leftHtml;

    const cacheEntry = {
      html,
      notes: extracted.notes,
      directives: extracted.directives,
    };
    setCachedSlide(hash, cacheEntry);

    return {
      index: slide.index,
      hash,
      startLine: slide.startLine,
      endLine: slide.endLine,
      rawMarkdown: slide.rawMarkdown,
      html,
      notes: extracted.notes,
      directives: extracted.directives,
    };
  });

  if (jobId < latestJobId) return null;

  return {
    type: 'COMPILED',
    jobId,
    config,
    slides: compiledSlides,
    stats: {
      cacheHits,
      cacheMisses,
      loadedLanguages: Array.from(loadedLangs),
      durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
    },
  };
}

self.addEventListener('message', async (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'CLEAR_CACHE') {
    slideCache.clear();
    return;
  }

  if (msg.type === 'COMPILE') {
    const jobId = Number(msg.jobId) || 0;
    if (jobId < latestJobId) return;
    latestJobId = jobId;

    try {
      const result = await compileDeck(jobId, msg.markdown ?? '');
      if (result && jobId >= latestJobId) {
        self.postMessage(result);
      }
    } catch (error) {
      if (jobId >= latestJobId) {
        self.postMessage({
          type: 'COMPILE_ERROR',
          jobId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
});
