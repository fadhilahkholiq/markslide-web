/**
 * Strict Main-Thread DOMPurify wrapper with explicit allowlist for slide HTML,
 * KaTeX MathML/SVG, Shiki inline color styles, and local asset URIs.
 */

import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
  // Document / Slide Layout
  'div', 'section', 'header', 'footer', 'article', 'aside', 'main',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'br', 'hr', 'span', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'mark', 'small', 'sub', 'sup',
  'blockquote', 'q', 'cite', 'pre', 'code', 'kbd', 'samp', 'var',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  'figure', 'figcaption', 'img', 'a', 'details', 'summary', 'input',
  // KaTeX MathML
  'math', 'semantics', 'mrow', 'mi', 'mo', 'mn', 'ms', 'mtext', 'mspace',
  'msqrt', 'mroot', 'mfrac', 'msup', 'msub', 'msubsup', 'mover', 'munder', 'munderover',
  'mtable', 'mtr', 'mtd', 'annotation', 'menclose', 'mpadded', 'mphantom', 'mstyle', 'mglyph', 'merror',
  // KaTeX SVG decorations (accents, stretchy radicals, arrows)
  'svg', 'path', 'line', 'rect', 'circle', 'g', 'use', 'defs', 'clipPath', 'polygon', 'polyline',
];

const ALLOWED_ATTR = [
  'class', 'style', 'id', 'title', 'alt', 'src', 'href', 'target', 'rel',
  'width', 'height', 'colspan', 'rowspan', 'align', 'start',
  'type', 'checked', 'disabled', 'tabindex',
  'aria-hidden', 'aria-label', 'role',
  // SVG attributes
  'viewBox', 'd', 'fill', 'stroke', 'stroke-width', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r',
  'points', 'transform', 'preserveAspectRatio', 'xmlns',
  // MathML attributes
  'encoding', 'mathvariant', 'fence', 'separator', 'stretchy', 'symmetric',
  'lspace', 'rspace', 'minsize', 'maxsize', 'accent', 'displaystyle', 'scriptlevel',
  'columnalign', 'rowalign', 'columnspacing', 'rowspacing', 'linethickness',
];

const FORBID_TAGS = [
  'script', 'iframe', 'object', 'embed', 'applet',
  'form', 'textarea', 'select', 'button',
  'style', 'link', 'meta', 'base', 'noscript', 'template',
];

// Permits https:, http:, mailto:, blob:, markslide-asset:, safe raster data:image/*, and relative/hash URIs.
// Blocks javascript:, vbscript:, data:text/html, etc.
const ALLOWED_URI_REGEXP =
  /^(?:(?:https?|mailto|blob|markslide-asset):|data:image\/(?:png|jpe?g|gif|webp|avif);|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i;

let hooksRegistered = false;

function ensurePurifyHooks() {
  if (hooksRegistered) return;
  hooksRegistered = true;

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') || '';
      if (/^https?:/i.test(href)) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }

    if (node.tagName === 'INPUT') {
      const inputType = (node.getAttribute('type') || '').toLowerCase();
      if (inputType !== 'checkbox') {
        node.remove();
        return;
      }
      node.setAttribute('disabled', '');
    }
  });
}

/**
 * Sanitize compiled slide HTML strictly on the Main Thread before DOM mount or export.
 * @param {string} dirtyHtml
 * @returns {string}
 */
export function sanitizeSlideHtml(dirtyHtml = '') {
  ensurePurifyHooks();
  return DOMPurify.sanitize(String(dirtyHtml), {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    FORBID_TAGS,
    ALLOWED_URI_REGEXP,
    ALLOW_DATA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
    RETURN_TRUSTED_TYPE: false,
  });
}
