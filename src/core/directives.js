/**
 * Per-slide HTML comment directive parser (`layout`, `bg`, `class`, `notes`)
 * and fence-aware / inline-code-aware two-column splitter (`<!-- col -->` or `::right::`).
 */

import { matchFenceClose, matchFenceOpen } from './splitter.js';

const ALLOWED_LAYOUTS = new Set(['default', 'cover', 'center', 'two-col', 'image-right']);
const DIRECTIVE_COMMENT_RE = /<!--\s*(layout|bg|class|notes|col)\s*(?::([\s\S]*?))?-->/gi;
const RIGHT_MARKER_LINE_RE = /^[ \t]*::right::[ \t]*$/;
const INLINE_CODE_RE = /(`+)([^`\n]+?)\1/g;

function sanitizeClassNames(raw) {
  return raw
    .trim()
    .split(/\s+/)
    .filter((token) => /^[A-Za-z0-9_-]+$/.test(token))
    .join(' ');
}

function sanitizeBgValue(raw) {
  const val = raw.trim();
  if (!val) return undefined;
  const lower = val.toLowerCase();
  if (
    lower.includes('javascript:') ||
    lower.includes('vbscript:') ||
    lower.includes('expression(') ||
    lower.includes(';') ||
    lower.includes('{') ||
    lower.includes('}')
  ) {
    return undefined;
  }
  return val;
}

function segmentByFences(rawMarkdown) {
  const lines = rawMarkdown.split('\n');
  const segments = [];
  let buffer = [];
  let activeFence = null;

  for (const line of lines) {
    if (activeFence) {
      buffer.push(line);
      if (matchFenceClose(line, activeFence)) {
        segments.push({ inFence: true, text: buffer.join('\n') });
        buffer = [];
        activeFence = null;
      }
      continue;
    }

    const opened = matchFenceOpen(line);
    if (opened) {
      if (buffer.length > 0) {
        segments.push({ inFence: false, text: buffer.join('\n') });
        buffer = [];
      }
      buffer.push(line);
      activeFence = opened;
      continue;
    }

    buffer.push(line);
  }

  if (buffer.length > 0) {
    segments.push({ inFence: Boolean(activeFence), text: buffer.join('\n') });
  }

  return segments;
}

function maskInlineCode(text, store) {
  return text.replace(INLINE_CODE_RE, (match) => {
    const idx = store.length;
    store.push(match);
    return `\u0000INLINECODE_${idx}\u0000`;
  });
}

function unmaskInlineCode(text, store) {
  return text.replace(/\u0000INLINECODE_(\d+)\u0000/g, (_, idx) => store[Number(idx)] ?? '');
}

function splitTwoColumns(segments, colSentinel) {
  const leftParts = [];
  const rightParts = [];
  let foundSplit = false;

  for (const seg of segments) {
    if (foundSplit) {
      rightParts.push(seg.text);
      continue;
    }

    if (seg.inFence) {
      leftParts.push(seg.text);
      continue;
    }

    const lines = seg.text.split('\n');
    const splitLineIdx = lines.findIndex(
      (line) => RIGHT_MARKER_LINE_RE.test(line) || line.includes(colSentinel)
    );

    if (splitLineIdx === -1) {
      leftParts.push(seg.text);
      continue;
    }

    foundSplit = true;
    const line = lines[splitLineIdx];

    if (RIGHT_MARKER_LINE_RE.test(line)) {
      leftParts.push(lines.slice(0, splitLineIdx).join('\n'));
      rightParts.push(lines.slice(splitLineIdx + 1).join('\n'));
    } else {
      const markerIdx = line.indexOf(colSentinel);
      const beforeMarker = line.slice(0, markerIdx);
      const afterMarker = line.slice(markerIdx + colSentinel.length);
      leftParts.push([...lines.slice(0, splitLineIdx), beforeMarker].join('\n'));
      rightParts.push([afterMarker, ...lines.slice(splitLineIdx + 1)].join('\n'));
    }
  }

  if (!foundSplit) {
    return {
      left: segments.map((s) => s.text).join('\n'),
      right: null,
    };
  }

  return {
    left: leftParts.join('\n').trim(),
    right: rightParts.join('\n').trim(),
  };
}

export function parseSlideDirectives(rawMarkdown = '') {
  const directives = { layout: 'default' };
  const notesList = [];
  const colSentinel = '\u0000MARKSLIDE_COL_SPLIT\u0000';
  const inlineCodeStore = [];

  const segments = segmentByFences(rawMarkdown).map((seg) => {
    if (seg.inFence) return seg;

    const masked = maskInlineCode(seg.text, inlineCodeStore);
    const cleaned = masked.replace(DIRECTIVE_COMMENT_RE, (fullMatch, rawKey, rawVal = '') => {
      const key = rawKey.toLowerCase();

      if (key === 'col') {
        return colSentinel;
      }

      if (key === 'layout') {
        const candidate = rawVal.trim().toLowerCase();
        if (ALLOWED_LAYOUTS.has(candidate)) {
          directives.layout = candidate;
        }
        return '';
      }

      if (key === 'bg') {
        const safeBg = sanitizeBgValue(rawVal);
        if (safeBg) directives.bg = safeBg;
        return '';
      }

      if (key === 'class') {
        const cls = sanitizeClassNames(rawVal);
        if (cls) {
          directives.className = directives.className
            ? `${directives.className} ${cls}`
            : cls;
        }
        return '';
      }

      if (key === 'notes') {
        const noteText = rawVal.trim();
        if (noteText) notesList.push(noteText);
        return '';
      }

      return fullMatch;
    });

    return { inFence: false, text: cleaned };
  });

  const { left, right } = splitTwoColumns(segments, colSentinel);

  if (right !== null && directives.layout === 'default') {
    directives.layout = 'two-col';
  }

  const restore = (text) =>
    unmaskInlineCode(text.replace(new RegExp(colSentinel, 'g'), ''), inlineCodeStore);

  return {
    markdown: restore(right !== null ? left : left.trim()),
    rightMarkdown: right !== null ? restore(right) : null,
    notes: notesList.join('\n\n'),
    directives,
  };
}
