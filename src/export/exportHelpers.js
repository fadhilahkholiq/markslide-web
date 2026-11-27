/**
 * Shared CSS inlining, asset Base64/ObjectURL resolution, sanitized slide DOM assembly,
 * and File System Access / Blob download helpers for Markslide exporters.
 */

import { sanitizeSlideHtml } from '../core/sanitizer.js';
import {
  ASSET_URI_PREFIX,
  resolveAssetToBase64,
  resolveAssetToObjectUrl,
} from '../storage/assetManager.js';

import baseCssRaw from '../themes/base.css?raw';
import minimalLightCssRaw from '../themes/minimal-light.css?raw';
import slateDarkCssRaw from '../themes/slate-dark.css?raw';
import paperSerifCssRaw from '../themes/paper-serif.css?raw';
import terminalCssRaw from '../themes/terminal.css?raw';
import katexCssRaw from 'katex/dist/katex.min.css?raw';

const THEME_CSS_MAP = {
  'minimal-light': minimalLightCssRaw,
  'slate-dark': slateDarkCssRaw,
  'paper-serif': paperSerifCssRaw,
  terminal: terminalCssRaw,
};

export function getThemeCss(theme = 'minimal-light') {
  return THEME_CSS_MAP[theme] || minimalLightCssRaw;
}

export function getBaseCss() {
  return baseCssRaw;
}

/**
 * Return KaTeX layout CSS with `@font-face` rules stripped so self-contained HTML
 * and SVG foreignObject exports never trigger missing relative font requests.
 */
export function getSelfContainedKatexCss() {
  return katexCssRaw.replace(/@font-face\s*\{[^}]*\}/g, '');
}

export function sanitizeExportFilename(title, ext) {
  const clean = String(title || 'presentation')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .trim();
  const base = clean || 'presentation';
  const suffix = ext.startsWith('.') ? ext : `.${ext}`;
  return base.toLowerCase().endsWith(suffix) ? base : `${base}${suffix}`;
}

function canUseNativeSavePicker() {
  if (typeof window.showSaveFilePicker !== 'function') return false;
  if (navigator.webdriver) return false;
  if (/HeadlessChrome|Electron/i.test(navigator.userAgent || '')) return false;
  return true;
}

export async function saveExportBlob(
  blob,
  filename,
  description,
  mimeType,
  ext,
  { directDownload = false } = {}
) {
  const canUseSavePicker = !directDownload && canUseNativeSavePicker();

  if (canUseSavePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description,
            accept: { [mimeType]: [ext] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { saved: true, filename: handle.name || filename };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { saved: false, filename };
      }
      // Fall through to Blob download fallback on unsupported/blocked picker
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { saved: true, filename };
}

function applyImageRightExportLayout(contentEl) {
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

  for (const node of Array.from(contentEl.childNodes)) {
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
 * Build a sanitized `<section class="slide-stage ...">` DOM node for export,
 * resolving all `markslide-asset://` images & backgrounds to Base64 or ObjectURLs.
 */
export async function buildExportSlideElement(
  slide,
  config,
  totalSlides,
  { inlineBase64 = true } = {}
) {
  const ratio = config?.ratio === '4:3' ? '4:3' : '16:9';
  const theme = config?.theme || 'minimal-light';

  const section = document.createElement('section');
  section.className = `slide-stage slide-theme-${theme}`;
  if (slide?.directives?.className) {
    section.classList.add(...slide.directives.className.split(/\s+/).filter(Boolean));
  }
  section.dataset.ratio = ratio;
  section.dataset.layout = slide?.directives?.layout || 'default';
  section.dataset.transition = 'none';

  const resolveUri = inlineBase64 ? resolveAssetToBase64 : resolveAssetToObjectUrl;

  const bg = slide?.directives?.bg;
  if (bg) {
    if (bg.startsWith(ASSET_URI_PREFIX)) {
      const resolvedBg = await resolveUri(bg);
      if (resolvedBg) {
        section.style.backgroundImage = `url("${resolvedBg}")`;
      }
    } else {
      section.style.background = bg;
    }
  }

  const contentEl = document.createElement('div');
  contentEl.className = 'slide-content';
  contentEl.innerHTML = sanitizeSlideHtml(slide?.html || '');

  if (section.dataset.layout === 'image-right') {
    applyImageRightExportLayout(contentEl);
  }

  const images = contentEl.querySelectorAll('img');
  await Promise.all(
    Array.from(images).map(async (img) => {
      const rawSrc = img.dataset.markslideAsset || img.getAttribute('src') || '';
      if (rawSrc.startsWith(ASSET_URI_PREFIX)) {
        const resolved = await resolveUri(rawSrc);
        if (resolved) {
          img.setAttribute('src', resolved);
        }
        img.removeAttribute('data-markslide-asset');
      }
    })
  );

  section.append(contentEl);

  if (config?.paginate !== false && totalSlides > 0) {
    const pageBadge = document.createElement('div');
    pageBadge.className = 'slide-pagination';
    pageBadge.textContent = `${slide.index + 1} / ${totalSlides}`;
    section.append(pageBadge);
  }

  return section;
}
