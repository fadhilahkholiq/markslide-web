# Markslide

**Markslide** is a 100% client-side, zero-server **Markdown-to-Slide Deck Builder** built with Vanilla JavaScript (ES Modules), Vite, WebAssembly, and native Browser APIs. Write Markdown in a live split-screen editor and present deterministic, publication-grade slide decks with fullscreen playback, Presenter View, offline storage, and client-side PDF/HTML exports.

> **Privacy First:** Every keystroke, image upload, syntax highlight, and export runs strictly inside your browser. No backend runtime, no telemetry, and no external CDN requests are made.

---

## Screenshots

### Split-Screen Editor & Deterministic Stage (`Minimal Light`)
<kbd>
  <img src="./docs/screenshots/01-workspace-split-screen.png" alt="Split-Screen Editor and Deterministic Stage (Minimal Light)" />
</kbd>

### Theme Switching (`Slate Dark`) & Shiki WASM Highlighting
<kbd>
  <img src="./docs/screenshots/02-theme-slate-dark.png" alt="Theme Switching (Slate Dark) and Shiki WASM Highlighting" />
</kbd>

### Slide Overview Grid (`G` / `O`)
<kbd>
  <img src="./docs/screenshots/03-overview-grid.png" alt="Slide Overview Grid" />
</kbd>

### Fullscreen Presentation Playback (`F`)
<kbd>
  <img src="./docs/screenshots/04-fullscreen-mode.png" alt="Fullscreen Presentation Playback" />
</kbd>

### Synchronized Presenter View (`P`)
<kbd>
  <img src="./docs/screenshots/05-presenter-view.png" alt="Synchronized Presenter View" />
</kbd>

### Client-Side Export Pipelines (Vector PDF, Binary `.pdf`, Standalone `.html`)
<kbd>
  <img src="./docs/screenshots/06-export-modal.png" alt="Client-Side Export Pipelines Modal" />
</kbd>

### Offline Documentation & User Manual (`/docs.html`)
<kbd>
  <img src="./docs/screenshots/07-user-manual.png" alt="Offline Documentation and User Manual" />
</kbd>

### Mobile Responsive Layout & Touch Swipe
<kbd>
  <img src="./docs/screenshots/08-mobile-preview.png" alt="Mobile Responsive Layout and Touch Swipe" />
</kbd>

---

## Features

- **Off-Main-Thread Compilation (`compiler.worker.js`)**
  - Fence-aware slide splitting on standalone `---` lines (ignores `---` inside backtick and tilde code fences).
  - Incremental per-slide FNV-1a 32-bit hashing so editing one slide never re-highlights unchanged slides.
  - Latest-wins `jobId` cancellation for lag-free typing.
  - Lazy-loaded **Shiki** syntax highlighting powered by the **Oniguruma WebAssembly** engine.
  - Offline **KaTeX** inline (`$...$`) and display (`$$...$$`) math rendering with locally bundled fonts.
  - GFM task lists and footnotes via `markdown-it-task-lists` and `markdown-it-footnote`.
  - Strict Main-Thread HTML sanitization via **DOMPurify** with an explicit tag, attribute, and URI allowlist.

- **Deterministic Slide Stage & Themes**
  - Fixed virtual coordinate canvas (`1280×720` for `16:9`, `1024×768` for `4:3`) scaled proportionally via `ResizeObserver` for identical layout across preview, overview, fullscreen, presenter view, and exports.
  - Four built-in themes: `minimal-light`, `slate-dark`, `paper-serif`, and `terminal`.
  - Five slide layouts: `default`, `cover`, `center`, `two-col` (`::right::` or `<!-- col -->`), and `image-right`.

- **Presentation Playback & Two-Tab Presenter View**
  - **Fullscreen Mode (`F`)** using the Fullscreen API with a CSS full-viewport fallback and automatic **Screen Wake Lock API** management.
  - **Slide Overview Grid (`G` / `O`)** displaying scaled thumbnails of every slide for quick navigation.
  - **Presenter View (`P` / `presenter.html`)** synchronized in real time via `BroadcastChannel` (Current Slide, Next Slide preview, Speaker Notes, Start/Pause/Reset timer, and bidirectional navigation).
  - **Responsive Mobile Support** with a compact header menu, `Editor` / `Preview` switcher below `768px`, and horizontal touch-swipe navigation.

- **Offline Storage, Local Media & File I/O**
  - Multi-deck persistence in **IndexedDB** (with automatic `localStorage` fallback).
  - Paste screenshots, drag-and-drop images, or insert local image files (`PNG`, `JPEG`, `WebP`, `GIF`, and sanitized `SVG`) stored offline under `markslide-asset://<uuid>` URIs.
  - Open and save `.md` files directly via the File System Access API with `<input type="file">` and `Blob` download fallbacks.

- **Three Client-Side Export Pipelines**
  - **Vector PDF (Print API)**: Injects exact `@page` slide dimensions and opens `window.print()` for crisp, selectable text and hyperlinks.
  - **Direct `.pdf` Download (`pdf.worker.js`)**: Rasterizes slides offscreen at `2×` resolution, encodes frames with `@jsquash/jpeg` (MozJPEG WASM), and packs exact landscape pages via `pdf-lib` with progress tracking and `AbortController` cancellation.
  - **Standalone HTML (`.html`)**: Bundles active theme CSS, inline Base64 images, and a lightweight self-contained slide player that opens offline via `file://`.

- **Built-In User Manual**
  - Dedicated offline documentation page at [`/docs.html`](./docs.html) with live topic filtering and copyable examples.

---

## Tech Stack

Markslide is engineered as a **100% client-side, zero-server static web application** using Vanilla JavaScript (ES Modules), Web Workers, WebAssembly, and native Browser APIs—without any backend runtime, external CDNs, or heavy UI frameworks.

| Layer | Technology | Version / Role |
| :--- | :--- | :--- |
| **Language & Runtime** | Vanilla JavaScript (ES2022 Modules) | Lightweight, framework-free architecture split cleanly across `core/`, `workers/`, `ui/`, `storage/`, `sync/`, and `export/` |
| **Build & Bundling** | `vite`, Rollup `manualChunks` | `^6.2.2` — Multi-entry build (`index.html`, `presenter.html`, `docs.html`), ES-module Web Workers, and granular chunk splitting for Cloudflare Pages |
| **Styling & Typography** | Tailwind CSS v4 (`@tailwindcss/vite`), CSS Custom Properties, `@fontsource/inter`, `@fontsource/jetbrains-mono` | `^4.0.14` / `^5.1.1` — Themeable editor/slide tokens and 100% locally bundled WOFF2 fonts (zero external font requests) |
| **Markdown & Math** | `markdown-it`, `markdown-it-footnote`, `markdown-it-task-lists`, `katex` | `^14.1.0` / `^4.0.0` / `^2.1.1` / `^0.16.21` — CommonMark/GFM parsing, footnotes, task lists, and offline inline/display LaTeX math |
| **Syntax Highlighting (WASM)** | `shiki` (Oniguruma WASM engine) | `^3.2.1` — Runs inside `compiler.worker.js` with lazy-loaded `@shikijs/langs` & `@shikijs/themes` chunks and FNV-1a per-slide caching |
| **Security & Sanitization** | `dompurify`, strict CSP (`public/_headers`) | `^3.2.4` — Main-Thread allowlist sanitization for slide HTML, KaTeX MathML/SVG, Shiki inline styles, and `markslide-asset:`/`blob:` URIs |
| **Binary PDF Export (WASM)** | `@jsquash/jpeg` (MozJPEG WASM), `pdf-lib` | `^1.5.0` / `^1.17.1` — Encodes `2×` rasterized slide frames inside `pdf.worker.js` and assembles exact `16:9` / `4:3` landscape `.pdf` files |
| **Vector PDF & HTML Export** | CSS `@page` / `@media print` / `window.print()`, Standalone HTML Bundler | Native selectable-text vector PDF printing and self-contained `.html` decks with Base64-inlined images and an embedded player |
| **Offline Storage & Sync** | `idb` (IndexedDB), `localStorage`, `BroadcastChannel` | `^8.0.2` — Multi-deck persistence, offline `markslide-asset://` media storage, and real-time Presenter View tab synchronization |
| **Native Browser APIs** | `ResizeObserver`, File System Access API, Fullscreen API, Screen Wake Lock API | Deterministic `1280×720` / `1024×768` stage scaling, `.md` file open/save (with `Blob` fallback), fullscreen, and screen-awake playback |

### Why This Stack?

- **60fps Typing Performance via Web Workers**: Markdown parsing, slide splitting, FNV-1a 32-bit hashing, and Shiki Oniguruma WASM highlighting run off the main thread in `compiler.worker.js`, while `2×` MozJPEG encoding and `pdf-lib` PDF assembly run in `pdf.worker.js` using `Transferable` buffers.
- **Deterministic WYSIWYG Rendering**: Instead of relying on viewport-relative CSS (`vw`/`vh`), slides render inside a fixed virtual coordinate space (`1280×720` or `1024×768`) dynamically scaled with `ResizeObserver`, guaranteeing identical typography and layout across the preview pane, fullscreen playback, Presenter View, and exported PDFs/HTML.
- **Zero-Network Privacy & Offline Reliability**: Every font, KaTeX asset, and `.wasm` binary is bundled locally into `dist/`, enforced by a strict Content Security Policy in [`public/_headers`](./public/_headers) (`'wasm-unsafe-eval'` with no external origins).
- **Cloudflare Pages Single-File Compliance**: Shiki grammars and themes are split into on-demand Rollup chunks in [`vite.config.js`](./vite.config.js) so every static asset stays well below Cloudflare Pages' 25 MB per-file limit.

---

## Slide Syntax Reference

### Deck Frontmatter (Optional)

```yaml
---
title: My Presentation
theme: minimal-light   # minimal-light | slate-dark | paper-serif | terminal
ratio: 16:9            # 16:9 | 4:3
paginate: true         # true | false
transition: fade       # none | fade | slide
---
```

### Per-Slide Directives

Place HTML comments anywhere inside a slide (outside fenced code blocks and inline code):

```markdown
<!-- layout: cover | center | two-col | image-right -->
<!-- bg: #0f172a -->
<!-- class: invert -->
<!-- notes: Speaker notes visible only in Presenter View -->
```

Use `::right::` or `<!-- col -->` to split left and right columns inside `layout: two-col` slides.

---

## Keyboard Shortcuts

Global presentation shortcuts are ignored automatically while typing inside the Markdown editor, inputs, or modals:

| Shortcut | Action |
| :--- | :--- |
| `ArrowRight`, `ArrowDown`, `Space`, `PageDown` | Next slide |
| `ArrowLeft`, `ArrowUp`, `PageUp` | Previous slide |
| `Home` / `End` | Jump to first / last slide |
| `F` | Toggle Fullscreen Mode |
| `P` | Open / sync Presenter View |
| `G` or `O` | Toggle Slide Overview Grid |
| `Escape` | Exit Fullscreen or close Overview Grid / modals |
| `Ctrl / Cmd + S` | Save deck and trigger `.md` file save |

---

## Getting Started

### Prerequisites

- **Node.js** `18+` (recommended `20+` or `22+`) and **npm**

### Installation & Local Development

```bash
npm install
npm run dev
```

### Production Build & Preview

```bash
npm run build
npm run preview
```

---

## Project Structure

```text
Markslide/
├── index.html                   # Main split-screen editor, stage & playback shell
├── presenter.html               # Synchronized secondary window for Presenter View
├── docs.html                    # Dedicated offline Documentation & User Manual
├── vite.config.js               # Multi-entry build, ES workers, WASM & chunk splitting
├── public/
│   ├── _headers                 # Cloudflare Pages CSP ('wasm-unsafe-eval') & cache rules
│   ├── favicon.svg
│   ├── og-image.png
│   ├── manifest.webmanifest
│   └── robots.txt
└── src/
    ├── main.js                  # Application bootstrapper
    ├── presenter.js             # Presenter View bootstrapper
    ├── docs.js                  # User Manual renderer & topic filter
    ├── core/                    # Splitter, directives, FNV-1a hash, KaTeX plugin, DOMPurify, state
    ├── workers/                 # compiler.worker.js (Shiki WASM) & pdf.worker.js (MozJPEG + pdf-lib)
    ├── ui/                      # Toolbar, split pane, editor, stage, fullscreen, overview, export modal
    ├── export/                  # Standalone HTML, Print Vector PDF, Binary PDF exporters
    ├── storage/                 # IndexedDB wrapper, assetManager, File System Access I/O
    ├── sync/                    # BroadcastChannel protocol
    ├── themes/                  # base.css, minimal-light.css, slate-dark.css, paper-serif.css, terminal.css
    └── styles/                  # Design tokens, Tailwind CSS v4, and bundled local fonts
```

---

## Deployment (Cloudflare Pages)

Markslide compiles into a static `dist/` directory configured for Cloudflare Pages:

- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Security & caching headers:** Defined in [`public/_headers`](./public/_headers), enforcing a strict zero-external-origin Content Security Policy with `'wasm-unsafe-eval'` for WebAssembly execution.
