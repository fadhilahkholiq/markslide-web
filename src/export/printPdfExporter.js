/**
 * Vector PDF exporter via native CSS `@media print`, dynamic `@page` size,
 * and `window.print()`.
 */

import { buildExportSlideElement } from './exportHelpers.js';

const PRINT_STYLE_ID = 'markslide-print-size';
const PRINT_MOUNT_ID = 'print-mount';

function cleanupPrintArtifacts() {
  document.getElementById(PRINT_MOUNT_ID)?.remove();
  document.getElementById(PRINT_STYLE_ID)?.remove();
}

export async function exportPrintPdf(slides, config) {
  cleanupPrintArtifacts();

  const ratio = config?.ratio === '4:3' ? '4:3' : '16:9';
  const pageWidth = ratio === '4:3' ? '1024px' : '1280px';
  const pageHeight = ratio === '4:3' ? '768px' : '720px';

  const styleEl = document.createElement('style');
  styleEl.id = PRINT_STYLE_ID;
  styleEl.textContent = `@page { size: ${pageWidth} ${pageHeight}; margin: 0; }`;

  const mountEl = document.createElement('div');
  mountEl.id = PRINT_MOUNT_ID;
  mountEl.style.display = 'none';

  const slideEls = await Promise.all(
    slides.map((slide) =>
      buildExportSlideElement(slide, config, slides.length, { inlineBase64: false })
    )
  );
  mountEl.append(...slideEls);

  document.head.append(styleEl);
  document.body.append(mountEl);

  // Ensure all slide images finish decoding before launching print dialog
  const imgs = Array.from(mountEl.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => (typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve()))
  );

  await new Promise((resolve) => {
    let cleaned = false;
    const finish = () => {
      if (cleaned) return;
      cleaned = true;
      window.removeEventListener('afterprint', finish);
      cleanupPrintArtifacts();
      resolve();
    };

    window.addEventListener('afterprint', finish, { once: true });

    try {
      window.print();
    } finally {
      // Fallback cleanup in environments where print() is synchronous or afterprint is omitted
      setTimeout(finish, 500);
    }
  });
}
