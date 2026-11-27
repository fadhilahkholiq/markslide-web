/**
 * Polished starter Markdown deck shown on first visit.
 * Demonstrates YAML frontmatter, layouts, two-column splits, Shiki highlighting,
 * KaTeX equations, task lists, footnotes, and speaker notes.
 */

export const STARTER_DECK_MARKDOWN = `---
title: Welcome to Markslide
theme: minimal-light
ratio: 16:9
paginate: true
transition: fade
---

<!-- layout: cover -->
<!-- notes: Welcome to Markslide! Everything runs 100% locally in your browser with zero server calls. -->

# Markslide

Write Markdown on the left. Present deterministic slides on the right.

---

<!-- layout: two-col -->
<!-- notes: Highlight how fenced --- delimiters are preserved and Shiki runs in a Web Worker. -->

## Code & Two-Column Layout

Split any slide cleanly with \`::right::\` or \`<!-- col -->\`.

\`\`\`js
// --- inside a fenced block never splits slides
export function scaleStage(box, stage) {
  const scale = Math.min(
    box.width / stage.width,
    box.height / stage.height
  );
  return \`translate(-50%, -50%) scale(\${scale})\`;
}
\`\`\`

::right::

## Offline KaTeX Math

Inline equations like $E = mc^2$ and display blocks render without network fonts:

$$
\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}
$$

- [x] Fence-aware slide splitting
- [x] Lazy Shiki Oniguruma WASM
- [x] IndexedDB offline persistence[^1]

[^1]: Every keystroke and pasted image stays strictly on your device.

---

<!-- layout: center -->
<!-- notes: Mention drag-and-drop and clipboard image paste with IndexedDB persistence. -->

## Paste or Drop Images Anytime

Paste a screenshot or drop a \`.png\`, \`.jpg\`, \`.webp\`, or \`.svg\` file directly into the editor.

Images persist in **IndexedDB** as \`markslide-asset://\` URIs and survive reloads.

---

<!-- class: invert -->
<!-- notes: Wrap up by inviting the audience to switch themes or aspect ratios in the toolbar. -->

## Keyboard & Presentation Ready

| Action | Shortcut |
| :--- | :--- |
| Next / Previous Slide | \`Space\`, \`ArrowRight\` / \`ArrowLeft\` |
| Fullscreen Mode | \`F\` |
| Presenter View / Overview Grid | \`P\` / \`G\` or \`O\` |
| Save Markdown | \`Ctrl / Cmd + S\` |
`;
