import './styles/app.css';

const SECTIONS = [
  {
    id: 'overview',
    title: 'Overview & Privacy',
    summary: '100% offline, zero-server Markdown slide builder.',
    blocks: [
      {
        type: 'paragraph',
        text: 'Markslide compiles Markdown, highlights code via Shiki Oniguruma WebAssembly, renders LaTeX equations with bundled KaTeX fonts, and packages PDF or standalone HTML exports entirely inside your browser.',
      },
      {
        type: 'bullets',
        items: [
          'Zero Server & Zero Telemetry: Every keystroke, pasted image, and export stays strictly on your device.',
          'Deterministic Stage: Every slide renders at a fixed 1280×720 (16:9) or 1024×768 (4:3) canvas and scales proportionally across editor preview, overview grid, fullscreen playback, presenter view, and exports.',
          'Strict Sanitization: All compiled HTML passes through a Main-Thread DOMPurify allowlist before mounting or exporting.',
        ],
      },
    ],
  },
  {
    id: 'syntax',
    title: 'Slide Syntax & Frontmatter',
    summary: 'Split slides with --- and configure deck defaults in YAML frontmatter.',
    blocks: [
      {
        type: 'paragraph',
        text: 'Separate slides using a standalone horizontal rule (---) on its own line. Standalone --- lines inside backtick (```) or tilde (~~~) fenced code blocks are ignored automatically.',
      },
      {
        type: 'code',
        label: 'Deck Frontmatter & Slide Delimiter',
        code: `---
title: My Presentation
theme: minimal-light   # minimal-light | slate-dark | paper-serif | terminal
ratio: 16:9            # 16:9 | 4:3
paginate: true         # true | false
transition: fade       # none | fade | slide
---

# First Slide

Content goes here.

---

# Second Slide`,
      },
      {
        type: 'table',
        headers: ['Key', 'Allowed Values', 'Default'],
        rows: [
          ['title', 'Any string', 'Untitled Presentation'],
          ['theme', 'minimal-light, slate-dark, paper-serif, terminal', 'minimal-light'],
          ['ratio', '16:9, 4:3', '16:9'],
          ['paginate', 'true, false', 'true'],
          ['transition', 'none, fade, slide', 'fade'],
        ],
      },
    ],
  },
  {
    id: 'directives',
    title: 'Per-Slide Directives & Layouts',
    summary: 'Control layout, background, invert class, two-column splits, and speaker notes.',
    blocks: [
      {
        type: 'paragraph',
        text: 'Place HTML comment directives anywhere inside a slide (outside fenced code blocks or inline code) to customize that slide independently.',
      },
      {
        type: 'table',
        headers: ['Directive', 'Example', 'Effect'],
        rows: [
          ['layout', '<!-- layout: cover -->', 'Applies default, cover, center, two-col, or image-right layout'],
          ['bg', '<!-- bg: #0f172a -->', 'Sets slide background color, CSS gradient, or markslide-asset:// image'],
          ['class', '<!-- class: invert -->', 'Adds CSS utility class (e.g. invert) to the slide stage'],
          ['notes', '<!-- notes: Key talking point -->', 'Visible only in Presenter View speaker notes'],
          ['col / ::right::', '::right:: or <!-- col -->', 'Splits content into left and right columns'],
        ],
      },
      {
        type: 'code',
        label: 'Two-Column & Speaker Notes Example',
        code: `<!-- layout: two-col -->
<!-- notes: Explain the left code sample before revealing the equation. -->

## Left Column

\`\`\`js
console.log('Syntax highlighted via Shiki WASM');
\`\`\`

::right::

## Right Column

Inline math $E = mc^2$ and display blocks:

$$
\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}
$$`,
      },
    ],
  },
  {
    id: 'media-storage',
    title: 'Images, Decks & Local Files',
    summary: 'Paste or drop images into IndexedDB and manage multiple decks.',
    blocks: [
      {
        type: 'bullets',
        items: [
          'Insert Local Images: Paste screenshots from your clipboard, drag-and-drop image files onto the editor, or click + Image in the editor status bar.',
          'Supported Formats: PNG, JPEG, WebP, GIF, and SVG (SVG uploads are sanitized before saving). A non-blocking warning appears if an image exceeds 5 MB.',
          'Virtual Asset URIs: Images are saved offline in IndexedDB as markslide-asset://<uuid> URIs, survive page reloads, and are automatically inlined as Base64 Data URIs during standalone HTML and Binary PDF exports.',
          'Multi-Deck Storage & .md Files: Use the Decks menu, + New, and Delete in the top bar to switch or manage decks. Use Open and Save (or Ctrl/Cmd + S) to read or write .md files directly on disk.',
        ],
      },
    ],
  },
  {
    id: 'shortcuts',
    title: 'Keyboard Shortcuts & Playback',
    summary: 'Navigate slides, open Overview Grid, or launch Fullscreen & Presenter View.',
    blocks: [
      {
        type: 'paragraph',
        text: 'Global presentation hotkeys are active whenever focus is outside the Markdown editor, inputs, and modals, so typing in the editor is never hijacked.',
      },
      {
        type: 'table',
        headers: ['Key(s)', 'Action'],
        rows: [
          ['ArrowRight, ArrowDown, Space, PageDown', 'Next slide'],
          ['ArrowLeft, ArrowUp, PageUp', 'Previous slide'],
          ['Home / End', 'Jump to first / last slide'],
          ['F', 'Toggle Fullscreen presentation mode (with Wake Lock)'],
          ['P', 'Open or focus synchronized Presenter View window'],
          ['G or O', 'Toggle Slide Overview Grid'],
          ['Escape', 'Exit Fullscreen or close Overview Grid / Export modal'],
          ['Ctrl / Cmd + S', 'Save deck immediately and trigger .md file save'],
        ],
      },
      {
        type: 'bullets',
        items: [
          'Cursor-to-Slide Sync: Moving your cursor in the editor automatically jumps the live preview to the corresponding slide. Toggle Sync Cursor in the editor footer anytime.',
          'Presenter View: Opens a synchronized window via BroadcastChannel with Current Slide, Next Slide preview, Speaker Notes, a Start/Pause/Reset timer, and bidirectional navigation.',
          'Mobile & Touch: On phones, switch between Editor and Preview tabs below the header, swipe left/right on the preview or fullscreen stage to change slides, and use Menu for deck and theme controls.',
        ],
      },
    ],
  },
  {
    id: 'exports',
    title: 'Exporting Presentations',
    summary: 'Export Vector PDFs, 2x rasterized Binary PDFs, or single-file HTML decks.',
    blocks: [
      {
        type: 'table',
        headers: ['Format', 'Pipeline', 'Best For'],
        rows: [
          [
            'Vector PDF (Print API)',
            'Injects exact @page dimensions and triggers window.print()',
            'Infinitely sharp selectable text, clickable links, and minimal file size',
          ],
          [
            'Direct .pdf Download',
            'Offscreen 2× rasterization → @jsquash/jpeg WASM → pdf-lib Web Worker',
            'One-click offline .pdf file download with progress bar and cancel support',
          ],
          [
            'Standalone HTML (.html)',
            'Inlines active theme CSS, Base64 images, and a ~2 KB slide player',
            'Portable single-file presentation that opens offline via file://',
          ],
        ],
      },
    ],
  },
];

function createCodeCard(label, code) {
  const wrapper = document.createElement('div');
  wrapper.className =
    'rounded-[var(--radius-lg)] border border-[var(--color-hairline)] bg-[var(--color-surface-soft)] overflow-hidden';

  const bar = document.createElement('div');
  bar.className =
    'px-4 py-2 border-b border-[var(--color-hairline)] bg-[var(--color-canvas)] flex items-center justify-between gap-2';

  const title = document.createElement('span');
  title.className = 'text-xs font-medium text-[var(--color-charcoal)]';
  title.textContent = label;

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'ms-pill-btn ms-pill-btn-secondary !h-7 !px-3 !text-xs';
  copyBtn.textContent = 'Copy';

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard?.writeText(code);
      copyBtn.textContent = 'Copied';
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1500);
    } catch {
      copyBtn.textContent = 'Unavailable';
    }
  });

  bar.append(title, copyBtn);

  const pre = document.createElement('pre');
  pre.className = 'm-0 p-4 overflow-x-auto text-[13px] leading-[1.55] font-mono text-[var(--color-ink)]';
  const codeEl = document.createElement('code');
  codeEl.textContent = code;
  pre.append(codeEl);

  wrapper.append(bar, pre);
  return wrapper;
}

function createTableCard(headers, rows) {
  const wrapper = document.createElement('div');
  wrapper.className =
    'rounded-[var(--radius-lg)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] overflow-x-auto';

  const table = document.createElement('table');
  table.className = 'w-full border-collapse text-left text-sm';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  headRow.className = 'border-b border-[var(--color-hairline)] bg-[var(--color-surface-soft)]';
  for (const h of headers) {
    const th = document.createElement('th');
    th.className = 'px-4 py-2.5 text-xs font-semibold text-[var(--color-ink)] whitespace-nowrap';
    th.textContent = h;
    headRow.append(th);
  }
  thead.append(headRow);

  const tbody = document.createElement('tbody');
  for (const row of rows) {
    const tr = document.createElement('tr');
    tr.className = 'border-b border-[var(--color-hairline)] last:border-b-0';
    row.forEach((cell, idx) => {
      const td = document.createElement('td');
      td.className =
        idx === 0
          ? 'px-4 py-2.5 font-mono text-xs text-[var(--color-ink)] align-top'
          : 'px-4 py-2.5 text-[13px] text-[var(--color-charcoal)] align-top leading-relaxed';
      td.textContent = cell;
      tr.append(td);
    });
    tbody.append(tr);
  }

  table.append(thead, tbody);
  wrapper.append(table);
  return wrapper;
}

function renderDocs(filterQuery = '') {
  const tocEl = document.getElementById('docs-toc');
  const contentEl = document.getElementById('docs-content');
  if (!tocEl || !contentEl) return;

  const q = filterQuery.trim().toLowerCase();
  const filtered = q
    ? SECTIONS.filter((sec) => {
        const hay = `${sec.title} ${sec.summary} ${JSON.stringify(sec.blocks)}`.toLowerCase();
        return hay.includes(q);
      })
    : SECTIONS;

  tocEl.replaceChildren();
  for (const sec of filtered) {
    const li = document.createElement('li');
    li.className = 'shrink-0';
    const link = document.createElement('a');
    link.href = `#${sec.id}`;
    link.className =
      'block px-3 py-1.5 rounded-full lg:rounded-[var(--radius-md)] text-[13px] font-medium ' +
      'text-[var(--color-charcoal)] hover:text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] ' +
      'border border-[var(--color-hairline)] lg:border-0 whitespace-nowrap no-underline transition-colors';
    link.textContent = sec.title;
    li.append(link);
    tocEl.append(li);
  }

  contentEl.replaceChildren();

  const hero = document.createElement('section');
  hero.className = 'pb-8 border-b border-[var(--color-hairline)] space-y-3';

  const heroTitle = document.createElement('h1');
  heroTitle.className = 'text-[30px] sm:text-[36px] leading-[1.15] font-semibold tracking-tight text-[var(--color-ink)]';
  heroTitle.textContent = 'Markslide User Manual';

  const heroLead = document.createElement('p');
  heroLead.className = 'text-base text-[var(--color-body)] leading-relaxed max-w-2xl';
  heroLead.textContent =
    'Everything you need to write, present, and export Markdown slide decks completely offline inside your browser.';

  hero.append(heroTitle, heroLead);
  contentEl.append(hero);

  if (filtered.length === 0) {
    const empty = document.createElement('p');
    empty.id = 'docs-empty-state';
    empty.className = 'text-sm text-[var(--color-body)] py-6';
    empty.textContent = `No topics matched "${filterQuery}".`;
    contentEl.append(empty);
    return;
  }

  for (const sec of filtered) {
    const sectionEl = document.createElement('section');
    sectionEl.id = sec.id;
    sectionEl.className = 'scroll-mt-20 space-y-4';

    const header = document.createElement('div');
    header.className = 'space-y-1';

    const h2 = document.createElement('h2');
    h2.className = 'text-[22px] sm:text-[24px] leading-[1.33] font-semibold text-[var(--color-ink)]';
    h2.textContent = sec.title;

    const sub = document.createElement('p');
    sub.className = 'text-sm text-[var(--color-body)]';
    sub.textContent = sec.summary;

    header.append(h2, sub);
    sectionEl.append(header);

    for (const block of sec.blocks) {
      if (block.type === 'paragraph') {
        const p = document.createElement('p');
        p.className = 'text-[15px] leading-[1.6] text-[var(--color-charcoal)]';
        p.textContent = block.text;
        sectionEl.append(p);
      } else if (block.type === 'bullets') {
        const ul = document.createElement('ul');
        ul.className = 'space-y-2 pl-5 list-disc text-[15px] leading-[1.6] text-[var(--color-charcoal)]';
        for (const item of block.items) {
          const li = document.createElement('li');
          const colonIdx = item.indexOf(': ');
          if (colonIdx !== -1) {
            const strong = document.createElement('strong');
            strong.className = 'text-[var(--color-ink)] font-semibold';
            strong.textContent = item.slice(0, colonIdx + 1);
            li.append(strong, document.createTextNode(item.slice(colonIdx + 1)));
          } else {
            li.textContent = item;
          }
          ul.append(li);
        }
        sectionEl.append(ul);
      } else if (block.type === 'code') {
        sectionEl.append(createCodeCard(block.label, block.code));
      } else if (block.type === 'table') {
        sectionEl.append(createTableCard(block.headers, block.rows));
      }
    }

    contentEl.append(sectionEl);
  }
}

export function bootstrapDocs() {
  const root = document.getElementById('docs-app');
  if (!root) return;

  renderDocs();

  const searchDesktop = document.getElementById('docs-search');
  const searchMobile = document.getElementById('docs-search-mobile');

  const syncSearch = (value, source) => {
    if (searchDesktop && source !== searchDesktop) searchDesktop.value = value;
    if (searchMobile && source !== searchMobile) searchMobile.value = value;
    renderDocs(value);
  };

  searchDesktop?.addEventListener('input', () => syncSearch(searchDesktop.value, searchDesktop));
  searchMobile?.addEventListener('input', () => syncSearch(searchMobile.value, searchMobile));

  root.dataset.ready = 'docs';
}

bootstrapDocs();
