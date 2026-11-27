/**
 * Fence-aware Markdown slide splitter and top-level YAML frontmatter parser.
 */

const ALLOWED_THEMES = new Set(['minimal-light', 'slate-dark', 'paper-serif', 'terminal']);
const ALLOWED_RATIOS = new Set(['16:9', '4:3']);
const ALLOWED_TRANSITIONS = new Set(['none', 'fade', 'slide']);

export const DEFAULT_DECK_CONFIG = Object.freeze({
  title: 'Untitled Presentation',
  theme: 'minimal-light',
  ratio: '16:9',
  paginate: true,
  transition: 'fade',
});

const FENCE_OPEN_RE = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/;
const SLIDE_DELIMITER_RE = /^[ \t]*---[ \t]*$/;
const YAML_LINE_RE = /^([A-Za-z0-9_-]+)[ \t]*:[ \t]*(.*)$/;

/**
 * Strip optional inline comments and surrounding quotes from a scalar YAML value.
 * @param {string} rawValue
 * @returns {string}
 */
function parseYamlScalar(rawValue) {
  const trimmed = rawValue.trim();
  if (!trimmed) return '';

  const firstChar = trimmed[0];
  if (firstChar === '"' || firstChar === "'") {
    const endQuoteIdx = trimmed.indexOf(firstChar, 1);
    if (endQuoteIdx !== -1) {
      return trimmed.slice(1, endQuoteIdx);
    }
    return trimmed.slice(1);
  }

  // Strip unquoted trailing `# comment`
  const commentIdx = trimmed.search(/[ \t]+#/);
  return (commentIdx !== -1 ? trimmed.slice(0, commentIdx) : trimmed).trim();
}

/**
 * Parse a flat YAML key-value frontmatter block into a validated DeckConfig.
 * @param {string[]} lines
 * @returns {typeof DEFAULT_DECK_CONFIG}
 */
function parseFrontmatterLines(lines) {
  const config = { ...DEFAULT_DECK_CONFIG };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const match = trimmed.match(YAML_LINE_RE);
    if (!match) continue;

    const key = match[1].toLowerCase();
    const value = parseYamlScalar(match[2]);

    switch (key) {
      case 'title':
        if (value) config.title = value;
        break;
      case 'theme':
        if (ALLOWED_THEMES.has(value)) config.theme = value;
        break;
      case 'ratio':
        if (ALLOWED_RATIOS.has(value)) config.ratio = value;
        break;
      case 'paginate':
        if (value === 'true') config.paginate = true;
        else if (value === 'false') config.paginate = false;
        break;
      case 'transition':
        if (ALLOWED_TRANSITIONS.has(value)) config.transition = value;
        break;
      default:
        break;
    }
  }

  return config;
}

/**
 * Check if a line opens a Markdown fenced code block.
 * Per CommonMark, backtick fence info strings cannot contain backticks.
 * @param {string} line
 * @returns {{ char: '`' | '~', length: number } | null}
 */
export function matchFenceOpen(line) {
  const match = line.match(FENCE_OPEN_RE);
  if (!match) return null;
  const marker = match[1];
  const info = match[2];
  const char = marker[0];
  if (char === '`' && info.includes('`')) return null;
  return { char, length: marker.length };
}

/**
 * Check if a line closes an active fenced code block.
 * @param {string} line
 * @param {{ char: '`' | '~', length: number }} fence
 * @returns {boolean}
 */
export function matchFenceClose(line, fence) {
  const trimmed = line.replace(/^[ \t]{0,3}/, '').replace(/[ \t]+$/, '');
  if (trimmed.length < fence.length) return false;
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] !== fence.char) return false;
  }
  return true;
}

/**
 * Detect and parse optional top-level YAML frontmatter.
 * @param {string[]} lines
 * @returns {{ config: typeof DEFAULT_DECK_CONFIG, bodyStartIndex: number }}
 */
function extractFrontmatter(lines) {
  if (lines.length === 0 || !SLIDE_DELIMITER_RE.test(lines[0])) {
    return { config: { ...DEFAULT_DECK_CONFIG }, bodyStartIndex: 0 };
  }

  let closingIndex = -1;
  let hasKeyValue = false;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (SLIDE_DELIMITER_RE.test(line)) {
      closingIndex = i;
      break;
    }

    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!YAML_LINE_RE.test(trimmed)) {
      // Not valid YAML frontmatter; treat leading `---` as normal deck content
      return { config: { ...DEFAULT_DECK_CONFIG }, bodyStartIndex: 0 };
    }
    hasKeyValue = true;
  }

  if (closingIndex === -1 || !hasKeyValue) {
    return { config: { ...DEFAULT_DECK_CONFIG }, bodyStartIndex: 0 };
  }

  return {
    config: parseFrontmatterLines(lines.slice(1, closingIndex)),
    bodyStartIndex: closingIndex + 1,
  };
}

/**
 * Parse frontmatter and split Markdown into slides while ignoring `---` inside code fences.
 * `startLine` and `endLine` are 1-based inclusive line numbers in the original source.
 *
 * @param {string} rawMarkdown
 * @returns {{
 *   config: typeof DEFAULT_DECK_CONFIG,
 *   slides: Array<{ index: number, startLine: number, endLine: number, rawMarkdown: string }>
 * }}
 */
export function splitSlides(rawMarkdown = '') {
  const normalized = String(rawMarkdown).replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const { config, bodyStartIndex } = extractFrontmatter(lines);

  const slides = [];
  let slideStartIdx = bodyStartIndex;
  let activeFence = null;

  for (let i = bodyStartIndex; i < lines.length; i++) {
    const line = lines[i];

    if (activeFence) {
      if (matchFenceClose(line, activeFence)) {
        activeFence = null;
      }
      continue;
    }

    const opened = matchFenceOpen(line);
    if (opened) {
      activeFence = opened;
      continue;
    }

    if (SLIDE_DELIMITER_RE.test(line)) {
      const slice = lines.slice(slideStartIdx, i);
      slides.push({
        index: slides.length,
        startLine: slideStartIdx + 1,
        endLine: Math.max(slideStartIdx + 1, i),
        rawMarkdown: slice.join('\n'),
      });
      slideStartIdx = i + 1;
    }
  }

  const tailSlice = lines.slice(slideStartIdx);
  const startLine = Math.min(slideStartIdx + 1, lines.length);
  const endLine = Math.max(startLine, lines.length);

  slides.push({
    index: slides.length,
    startLine,
    endLine,
    rawMarkdown: tailSlice.join('\n'),
  });

  return { config, slides };
}

/**
 * Insert or update a key in the top-level YAML frontmatter without disturbing slide bodies.
 * @param {string} rawMarkdown
 * @param {string} key
 * @param {string | boolean} value
 * @returns {string}
 */
export function upsertFrontmatterField(rawMarkdown = '', key, value) {
  const normalized = String(rawMarkdown).replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const formattedVal = String(value);

  if (lines.length > 0 && SLIDE_DELIMITER_RE.test(lines[0])) {
    let closingIndex = -1;
    let validYaml = true;

    for (let i = 1; i < lines.length; i++) {
      if (SLIDE_DELIMITER_RE.test(lines[i])) {
        closingIndex = i;
        break;
      }
      const trimmed = lines[i].trim();
      if (trimmed && !trimmed.startsWith('#') && !YAML_LINE_RE.test(trimmed)) {
        validYaml = false;
        break;
      }
    }

    if (validYaml && closingIndex !== -1) {
      const fmLines = lines.slice(1, closingIndex);
      const keyRe = new RegExp(`^(${key})[ \\t]*:.*$`, 'i');
      const existingIdx = fmLines.findIndex((l) => keyRe.test(l.trim()));

      if (existingIdx !== -1) {
        fmLines[existingIdx] = `${key}: ${formattedVal}`;
      } else {
        fmLines.push(`${key}: ${formattedVal}`);
      }

      return ['---', ...fmLines, '---', ...lines.slice(closingIndex + 1)].join('\n');
    }
  }

  return ['---', `${key}: ${formattedVal}`, '---', '', normalized].join('\n');
}
