/**
 * Export modal UI adhering to DESIGN.md (`#ffffff` card, `#e5e5e5` hairlines,
 * pill controls, `#000000` primary CTA) supporting Vector PDF, Binary PDF (with progress + abort),
 * and Standalone Single-File HTML export.
 */

import { exportStandaloneHtml } from '../export/htmlExporter.js';
import { exportPrintPdf } from '../export/printPdfExporter.js';
import { exportBinaryPdf } from '../export/binaryPdfExporter.js';

export function createExportModal({ getState, onNotify }) {
  let isOpen = false;
  /** @type {AbortController | null} */
  let activeAbortController = null;

  const backdrop = document.createElement('div');
  backdrop.id = 'export-modal';
  backdrop.hidden = true;
  backdrop.className =
    'fixed inset-0 z-[80] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Export presentation');

  const card = document.createElement('div');
  card.className =
    'w-full max-w-lg rounded-[var(--radius-lg)] border border-[var(--color-hairline)] ' +
    'bg-[var(--color-canvas)] text-[var(--color-ink)] shadow-xl overflow-hidden';

  const header = document.createElement('div');
  header.className =
    'px-6 py-4 border-b border-[var(--color-hairline)] flex items-center justify-between';

  const titleEl = document.createElement('h2');
  titleEl.className = 'text-base font-semibold';
  titleEl.textContent = 'Export Presentation';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'export-close';
  closeBtn.className = 'ms-pill-btn ms-pill-btn-secondary !h-8 !px-3 !text-xs';
  closeBtn.textContent = 'Close';

  header.append(titleEl, closeBtn);

  const body = document.createElement('div');
  body.className = 'p-6 space-y-3';

  function makeOptionRow({ id, title, desc, buttonText, primary = false }) {
    const row = document.createElement('div');
    row.className =
      'p-4 rounded-[var(--radius-md)] border border-[var(--color-hairline)] ' +
      'bg-[var(--color-surface-soft)] flex items-center justify-between gap-4';

    const textCol = document.createElement('div');
    textCol.className = 'space-y-1 min-w-0';

    const rowTitle = document.createElement('div');
    rowTitle.className = 'text-sm font-semibold text-[var(--color-ink)]';
    rowTitle.textContent = title;

    const rowDesc = document.createElement('p');
    rowDesc.className = 'text-xs text-[var(--color-body)] leading-relaxed';
    rowDesc.textContent = desc;

    textCol.append(rowTitle, rowDesc);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = id;
    btn.className = primary
      ? 'ms-pill-btn ms-pill-btn-primary shrink-0'
      : 'ms-pill-btn ms-pill-btn-secondary shrink-0';
    btn.textContent = buttonText;

    row.append(textCol, btn);
    return { row, btn };
  }

  const vectorRow = makeOptionRow({
    id: 'btn-export-vector-pdf',
    title: 'Vector PDF (Print API)',
    desc: 'Crisp selectable text & hyperlinks via native @page print layout.',
    buttonText: 'Print PDF',
    primary: true,
  });

  const binaryRow = makeOptionRow({
    id: 'btn-export-binary-pdf',
    title: 'Direct .pdf Download',
    desc: 'Offline WASM JPEG + pdf-lib export at 2x resolution.',
    buttonText: 'Download .pdf',
  });

  const htmlRow = makeOptionRow({
    id: 'btn-export-html',
    title: 'Standalone HTML (.html)',
    desc: 'Single portable file with embedded Base64 images & player.',
    buttonText: 'Export .html',
  });

  const progressBox = document.createElement('div');
  progressBox.id = 'export-progress-box';
  progressBox.hidden = true;
  progressBox.className =
    'p-4 rounded-[var(--radius-md)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] space-y-2.5';

  const progressHeader = document.createElement('div');
  progressHeader.className = 'flex items-center justify-between gap-2 text-xs';

  const progressLabel = document.createElement('span');
  progressLabel.id = 'export-progress-label';
  progressLabel.className = 'font-mono text-[var(--color-charcoal)]';
  progressLabel.textContent = 'Preparing export…';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.id = 'btn-export-cancel';
  cancelBtn.className = 'ms-pill-btn ms-pill-btn-secondary !h-7 !px-3 !text-xs';
  cancelBtn.textContent = 'Cancel';

  progressHeader.append(progressLabel, cancelBtn);

  const track = document.createElement('div');
  track.className = 'w-full h-2 rounded-full bg-[var(--color-surface-soft)] border border-[var(--color-hairline)] overflow-hidden';

  const fill = document.createElement('div');
  fill.id = 'export-progress-fill';
  fill.className = 'h-full bg-[var(--color-primary)] transition-[width] duration-150';
  fill.style.width = '0%';

  track.append(fill);
  progressBox.append(progressHeader, track);

  body.append(vectorRow.row, binaryRow.row, htmlRow.row, progressBox);
  card.append(header, body);
  backdrop.append(card);
  document.body.append(backdrop);

  function setBusy(busy) {
    vectorRow.btn.disabled = busy;
    binaryRow.btn.disabled = busy;
    htmlRow.btn.disabled = busy;
    progressBox.hidden = !busy;
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    backdrop.hidden = false;
    backdrop.dataset.open = 'true';
  }

  function close() {
    if (!isOpen) return;
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    isOpen = false;
    delete backdrop.dataset.open;
    backdrop.hidden = true;
    setBusy(false);
    fill.style.width = '0%';
  }

  vectorRow.btn.addEventListener('click', async () => {
    const { slides, config } = getState();
    close();
    try {
      await exportPrintPdf(slides, config);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Print export failed', 'error');
    }
  });

  htmlRow.btn.addEventListener('click', async () => {
    const { slides, config } = getState();
    try {
      const res = await exportStandaloneHtml(slides, config, { directDownload: true });
      if (res?.saved) {
        onNotify?.(`Exported "${res.filename}".`, 'info');
        close();
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'HTML export failed', 'error');
    }
  });

  binaryRow.btn.addEventListener('click', async () => {
    const { slides, config } = getState();
    activeAbortController = new AbortController();
    setBusy(true);
    fill.style.width = '0%';
    progressLabel.textContent = `Slide 1 of ${slides.length}`;

    try {
      const res = await exportBinaryPdf({
        slides,
        config,
        signal: activeAbortController.signal,
        onProgress: ({ current, total, phase }) => {
          const pct = total > 0 ? Math.round((current / total) * 100) : 0;
          fill.style.width = `${pct}%`;
          const verb = phase === 'packing' ? 'Packing PDF' : `Slide ${current} of ${total}`;
          progressLabel.textContent = verb;
        },
      });
      if (res?.saved) {
        onNotify?.(`Exported "${res.filename}".`, 'info');
      }
      close();
    } catch (err) {
      if (err?.name === 'AbortError') {
        onNotify?.('PDF export cancelled.', 'info');
      } else {
        onNotify?.(err instanceof Error ? err.message : 'Binary PDF export failed', 'error');
      }
      activeAbortController = null;
      setBusy(false);
    }
  });

  cancelBtn.addEventListener('click', () => {
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
  });

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  return {
    open,
    close,
    isOpen: () => isOpen,
    destroy() {
      close();
      backdrop.remove();
    },
  };
}
