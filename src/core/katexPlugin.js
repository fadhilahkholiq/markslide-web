/**
 * Lightweight KaTeX inline (`$...$`) and display (`$$...$$`) plugin for markdown-it.
 */

function isValidInlineDelim(state, pos) {
  const max = state.posMax;
  const prevChar = pos > 0 ? state.src.charCodeAt(pos - 1) : -1;
  const nextChar = pos + 1 <= max ? state.src.charCodeAt(pos + 1) : -1;

  // Reject whitespace right after opening `$`
  const canOpen =
    nextChar !== -1 &&
    nextChar !== 0x20 /* space */ &&
    nextChar !== 0x09 /* tab */ &&
    nextChar !== 0x0a /* \n */ &&
    nextChar !== 0x24 /* $ */;

  // Reject whitespace right before closing `$` or a digit immediately after closing `$` (e.g. "$5 and $10")
  const canClose =
    prevChar !== -1 &&
    prevChar !== 0x20 &&
    prevChar !== 0x09 &&
    prevChar !== 0x0a &&
    !(nextChar >= 0x30 && nextChar <= 0x39);

  return { canOpen, canClose };
}

function mathInline(state, silent) {
  if (state.src[state.pos] !== '$') return false;

  const openCheck = isValidInlineDelim(state, state.pos);
  if (!openCheck.canOpen) {
    if (!silent) state.pending += '$';
    state.pos += 1;
    return true;
  }

  const start = state.pos + 1;
  let match = start;

  while ((match = state.src.indexOf('$', match)) !== -1) {
    // Count preceding backslashes to skip escaped `\$`
    let backslashes = 0;
    let cursor = match - 1;
    while (cursor >= start && state.src[cursor] === '\\') {
      backslashes += 1;
      cursor -= 1;
    }

    if (backslashes % 2 === 1) {
      match += 1;
      continue;
    }

    // Stop if there is a blank line between opening and closing `$`
    const slice = state.src.slice(start, match);
    if (slice.includes('\n\n')) return false;

    const closeCheck = isValidInlineDelim(state, match);
    if (closeCheck.canClose) {
      if (!silent) {
        const token = state.push('math_inline', 'math', 0);
        token.markup = '$';
        token.content = slice.trim();
      }
      state.pos = match + 1;
      return true;
    }

    match += 1;
  }

  if (!silent) state.pending += '$';
  state.pos += 1;
  return true;
}

function mathBlock(state, startLine, endLine, silent) {
  let pos = state.bMarks[startLine] + state.tShift[startLine];
  let max = state.eMarks[startLine];

  if (pos + 2 > max) return false;
  if (state.src.slice(pos, pos + 2) !== '$$') return false;

  pos += 2;
  let firstLine = state.src.slice(pos, max);

  if (silent) return true;

  let nextLine = startLine;
  let closed = false;

  if (firstLine.trim().endsWith('$$')) {
    firstLine = firstLine.trim().slice(0, -2);
    closed = true;
  }

  let content = firstLine;

  if (!closed) {
    const lines = firstLine.trim() ? [firstLine] : [];
    while (++nextLine < endLine) {
      pos = state.bMarks[nextLine] + state.tShift[nextLine];
      max = state.eMarks[nextLine];

      if (pos < max && state.tShift[nextLine] < state.blkIndent) {
        break;
      }

      const lineText = state.src.slice(pos, max);
      if (lineText.trim().endsWith('$$')) {
        const lastPart = lineText.slice(0, lineText.lastIndexOf('$$'));
        if (lastPart.trim()) lines.push(lastPart);
        closed = true;
        break;
      }
      lines.push(lineText);
    }
    content = lines.join('\n');
  }

  state.line = nextLine + 1;

  const token = state.push('math_block', 'math', 0);
  token.block = true;
  token.content = content.trim();
  token.map = [startLine, state.line];
  token.markup = '$$';
  return true;
}

/**
 * Register KaTeX inline and display math rules on a markdown-it instance.
 * @param {import('markdown-it')} md
 * @param {typeof import('katex').default} katex
 */
export function katexPlugin(md, katex) {
  md.inline.ruler.after('backticks', 'math_inline', mathInline);
  md.block.ruler.before('fence', 'math_block', mathBlock, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  });

  md.renderer.rules.math_inline = (tokens, idx) => {
    try {
      return katex.renderToString(tokens[idx].content, {
        displayMode: false,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return `<code class="math-error">${md.utils.escapeHtml(tokens[idx].content)}</code>`;
    }
  };

  md.renderer.rules.math_block = (tokens, idx) => {
    try {
      const rendered = katex.renderToString(tokens[idx].content, {
        displayMode: true,
        throwOnError: false,
        strict: false,
      });
      return `<div class="math-block">${rendered}</div>\n`;
    } catch {
      return `<pre class="math-error"><code>${md.utils.escapeHtml(tokens[idx].content)}</code></pre>\n`;
    }
  };
}
