/**
 * Markdown editor pane with instant input handling, cursor-to-slide sync,
 * clipboard image paste, drag-and-drop image upload, and 5 MB size warnings.
 */

import { storeImageAsset, SUPPORTED_IMAGE_MIME_TYPES } from '../storage/assetManager.js';

function getCursorPosition(textarea) {
  const pos = textarea.selectionStart || 0;
  const before = textarea.value.slice(0, pos);
  const lastNewline = before.lastIndexOf('\n');
  let line = 1;
  for (let i = 0; i < before.length; i++) {
    if (before.charCodeAt(i) === 10) line += 1;
  }
  const col = lastNewline === -1 ? pos + 1 : pos - lastNewline;
  return { line, col };
}

function insertTextAtCursor(textarea, text) {
  let start = textarea.selectionStart ?? textarea.value.length;
  let end = textarea.selectionEnd ?? start;

  // Avoid breaking top-level YAML frontmatter if caret is still at line 1 before closing `---`
  const fmMatch = textarea.value.match(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*\r?\n?/);
  if (fmMatch && start < fmMatch[0].length) {
    start = fmMatch[0].length;
    end = start;
  }

  textarea.setRangeText(text, start, end, 'end');
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

export function createEditor({
  containerEl,
  getDeckId,
  onInput,
  onCursorLine,
  onToggleSyncScroll,
  onSaveShortcut,
}) {
  containerEl.classList.add(
    'relative',
    'flex',
    'flex-col',
    'h-full',
    'min-w-0',
    'bg-[var(--color-canvas)]'
  );

  const textarea = document.createElement('textarea');
  textarea.id = 'markdown-editor';
  textarea.spellcheck = false;
  textarea.autocomplete = 'off';
  textarea.placeholder = 'Write Markdown slides separated by ---';
  textarea.setAttribute('aria-label', 'Markdown slide editor');
  textarea.className =
    'flex-1 w-full resize-none border-0 outline-none px-4 sm:px-6 py-4 sm:py-5 ' +
    'bg-[var(--color-canvas)] text-[var(--color-ink)] placeholder:text-[var(--color-mute)] ' +
    'font-mono text-[16px] md:text-[14px] leading-[1.6]';

  const dropOverlay = document.createElement('div');
  dropOverlay.className =
    'hidden absolute inset-3 rounded-[var(--radius-lg)] border-2 border-dashed ' +
    'border-[var(--color-hairline-strong)] bg-[var(--color-surface-soft)]/95 ' +
    'items-center justify-center pointer-events-none z-10';
  const dropLabel = document.createElement('span');
  dropLabel.className =
    'px-4 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-on-primary)] text-xs font-medium';
  dropLabel.textContent = 'Drop image to insert into slide';
  dropOverlay.append(dropLabel);

  const noticeEl = document.createElement('div');
  noticeEl.className =
    'hidden mx-4 mb-2 px-3.5 py-2 rounded-[var(--radius-md)] border text-xs font-medium flex items-center justify-between gap-2';

  const footer = document.createElement('div');
  footer.className =
    'h-10 sm:h-9 px-3 sm:px-4 border-t border-[var(--color-hairline)] bg-[var(--color-surface-soft)] ' +
    'flex items-center justify-between gap-2 sm:gap-3 text-xs text-[var(--color-body)] shrink-0';

  const cursorMeta = document.createElement('span');
  cursorMeta.className = 'font-mono truncate';
  cursorMeta.textContent = 'Ln 1, Col 1';

  const rightControls = document.createElement('div');
  rightControls.className = 'flex items-center gap-1.5 sm:gap-2 shrink-0';

  const compileMeta = document.createElement('span');
  compileMeta.className = 'hidden sm:inline font-mono text-[11px] text-[var(--color-mute)]';

  const syncBtn = document.createElement('button');
  syncBtn.type = 'button';
  syncBtn.className = 'ms-pill-btn ms-pill-btn-secondary !h-6 !px-2.5 !text-[11px]';
  syncBtn.setAttribute('aria-pressed', 'true');
  syncBtn.textContent = 'Sync Cursor';
  syncBtn.title = 'Automatically jump preview stage to the slide under your cursor';

  const imageInput = document.createElement('input');
  imageInput.type = 'file';
  imageInput.id = 'image-upload-input';
  imageInput.accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';
  imageInput.className = 'sr-only';

  const imageBtn = document.createElement('button');
  imageBtn.type = 'button';
  imageBtn.id = 'btn-insert-image';
  imageBtn.className = 'ms-pill-btn ms-pill-btn-secondary !h-6 !px-2.5 !text-[11px]';
  imageBtn.textContent = '+ Image';
  imageBtn.title = 'Insert local image (stored offline in IndexedDB)';

  rightControls.append(compileMeta, imageInput, imageBtn, syncBtn);
  footer.append(cursorMeta, rightControls);
  containerEl.append(textarea, dropOverlay, noticeEl, footer);

  let lastReportedLine = -1;
  let noticeTimer = null;

  function showNotice(message, tone = 'info') {
    if (noticeTimer) {
      clearTimeout(noticeTimer);
      noticeTimer = null;
    }

    noticeEl.textContent = message;
    noticeEl.classList.remove('hidden');

    if (tone === 'warning') {
      noticeEl.style.backgroundColor = '#fffbeb';
      noticeEl.style.borderColor = '#fde68a';
      noticeEl.style.color = '#92400e';
    } else if (tone === 'error') {
      noticeEl.style.backgroundColor = '#fef2f2';
      noticeEl.style.borderColor = '#fecaca';
      noticeEl.style.color = '#991b1b';
    } else {
      noticeEl.style.backgroundColor = 'var(--color-surface-soft)';
      noticeEl.style.borderColor = 'var(--color-hairline)';
      noticeEl.style.color = 'var(--color-charcoal)';
    }

    noticeTimer = setTimeout(() => {
      noticeEl.classList.add('hidden');
      noticeTimer = null;
    }, 5000);
  }

  function updateCursor({ emitSlideSync = true } = {}) {
    const { line, col } = getCursorPosition(textarea);
    cursorMeta.textContent = `Ln ${line}, Col ${col}`;
    if (emitSlideSync && line !== lastReportedLine) {
      lastReportedLine = line;
      onCursorLine?.(line);
    }
  }

  async function handleImageFiles(files) {
    const imageFiles = Array.from(files || []).filter((f) => f.type?.startsWith('image/'));
    if (imageFiles.length === 0) return false;

    for (const file of imageFiles) {
      if (!SUPPORTED_IMAGE_MIME_TYPES.has(file.type)) {
        showNotice(`Unsupported image type: ${file.type}`, 'error');
        continue;
      }

      try {
        const result = await storeImageAsset(file, getDeckId());
        const alt = (file.name || 'image').replace(/\.[^.]+$/, '').replace(/[\[\]]/g, '');
        insertTextAtCursor(textarea, `![${alt || 'image'}](${result.uri})\n`);

        if (result.exceedsSizeWarning) {
          const mb = (result.size / (1024 * 1024)).toFixed(1);
          showNotice(
            `Image is ${mb} MB (> 5 MB). Large images increase offline storage and export sizes.`,
            'warning'
          );
        } else {
          showNotice(`Saved image locally (${Math.round(result.size / 1024)} KB).`, 'info');
        }
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Failed to store image', 'error');
      }
    }

    return true;
  }

  function handleInput() {
    updateCursor({ emitSlideSync: false });
    const { line } = getCursorPosition(textarea);
    lastReportedLine = line;
    onInput?.(textarea.value, line);
  }

  function handleKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      onSaveShortcut?.();
      return;
    }

    if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      insertTextAtCursor(textarea, '  ');
    }
  }

  function handlePaste(event) {
    const items = event.clipboardData?.items;
    const files = [];

    if (items) {
      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
    } else if (event.clipboardData?.files?.length) {
      files.push(...event.clipboardData.files);
    }

    if (files.some((f) => f.type?.startsWith('image/'))) {
      event.preventDefault();
      handleImageFiles(files);
    }
  }

  function handleDragOver(event) {
    if (event.dataTransfer?.types?.includes('Files')) {
      event.preventDefault();
      dropOverlay.classList.remove('hidden');
      dropOverlay.classList.add('flex');
    }
  }

  function handleDragLeave(event) {
    if (event.relatedTarget && containerEl.contains(event.relatedTarget)) return;
    dropOverlay.classList.add('hidden');
    dropOverlay.classList.remove('flex');
  }

  function handleDrop(event) {
    dropOverlay.classList.add('hidden');
    dropOverlay.classList.remove('flex');

    const files = event.dataTransfer?.files;
    if (files && Array.from(files).some((f) => f.type?.startsWith('image/'))) {
      event.preventDefault();
      handleImageFiles(files);
    }
  }

  function handleSyncToggle() {
    const next = syncBtn.getAttribute('aria-pressed') !== 'true';
    syncBtn.setAttribute('aria-pressed', String(next));
    onToggleSyncScroll?.(next);
  }

  function handleImageButtonClick() {
    imageInput.value = '';
    imageInput.click();
  }

  function handleImageInputChange() {
    if (imageInput.files?.length) {
      handleImageFiles(imageInput.files);
      imageInput.value = '';
    }
  }

  textarea.addEventListener('input', handleInput);
  textarea.addEventListener('keydown', handleKeyDown);
  textarea.addEventListener('keyup', () => updateCursor({ emitSlideSync: true }));
  textarea.addEventListener('click', () => updateCursor({ emitSlideSync: true }));
  textarea.addEventListener('paste', handlePaste);
  containerEl.addEventListener('dragover', handleDragOver);
  containerEl.addEventListener('dragleave', handleDragLeave);
  containerEl.addEventListener('drop', handleDrop);
  syncBtn.addEventListener('click', handleSyncToggle);
  imageBtn.addEventListener('click', handleImageButtonClick);
  imageInput.addEventListener('change', handleImageInputChange);

  return {
    setValue(value, { resetCursor = false } = {}) {
      if (textarea.value === value) return;
      textarea.value = value;
      if (resetCursor) {
        textarea.setSelectionRange(0, 0);
        lastReportedLine = 1;
      }
      updateCursor({ emitSlideSync: false });
    },

    getValue() {
      return textarea.value;
    },

    setCompileStats(stats, slideCount) {
      if (!stats) {
        compileMeta.textContent = '';
        return;
      }
      compileMeta.textContent = `${slideCount} slides · ${stats.durationMs} ms`;
    },

    setSyncScroll(enabled) {
      syncBtn.setAttribute('aria-pressed', String(Boolean(enabled)));
    },

    showNotice,

    focus() {
      textarea.focus();
    },

    destroy() {
      if (noticeTimer) clearTimeout(noticeTimer);
      textarea.removeEventListener('input', handleInput);
      textarea.removeEventListener('keydown', handleKeyDown);
      textarea.removeEventListener('paste', handlePaste);
      containerEl.removeEventListener('dragover', handleDragOver);
      containerEl.removeEventListener('dragleave', handleDragLeave);
      containerEl.removeEventListener('drop', handleDrop);
      syncBtn.removeEventListener('click', handleSyncToggle);
      imageBtn.removeEventListener('click', handleImageButtonClick);
      imageInput.removeEventListener('change', handleImageInputChange);
    },
  };
}
