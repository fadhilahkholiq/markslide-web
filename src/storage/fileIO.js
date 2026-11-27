/**
 * Local `.md` File System Access API open/save with automatic
 * `<input type="file">` and `Blob` download fallbacks.
 */

const MARKDOWN_FILE_TYPES = [
  {
    description: 'Markdown files',
    accept: {
      'text/markdown': ['.md', '.markdown'],
      'text/plain': ['.txt'],
    },
  },
];

function sanitizeFilename(name) {
  const cleaned = String(name || 'presentation')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .trim();
  const base = cleaned || 'presentation';
  return /\.(md|markdown)$/i.test(base) ? base : `${base}.md`;
}

/**
 * Open a `.md` file from disk using File System Access API or fallback file input.
 * Returns `null` if the user cancels the dialog.
 * @returns {Promise<{ name: string, content: string, fileHandle: FileSystemFileHandle | null } | null>}
 */
export async function openMarkdownFile() {
  if (typeof window.showOpenFilePicker === 'function') {
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: MARKDOWN_FILE_TYPES,
      });
      const file = await handle.getFile();
      const content = await file.text();
      return { name: file.name, content, fileHandle: handle };
    } catch (err) {
      if (err?.name === 'AbortError') return null;
      throw err;
    }
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.md,.markdown,.txt,text/markdown,text/plain';
    input.style.display = 'none';

    let settled = false;
    const cleanup = () => input.remove();

    input.addEventListener('change', async () => {
      settled = true;
      const file = input.files?.[0];
      cleanup();
      if (!file) {
        resolve(null);
        return;
      }
      const content = await file.text();
      resolve({ name: file.name, content, fileHandle: null });
    });

    input.addEventListener('cancel', () => {
      settled = true;
      cleanup();
      resolve(null);
    });

    // Fallback cleanup if browser omits cancel event on file picker dismissal
    window.addEventListener(
      'focus',
      () => {
        setTimeout(() => {
          if (!settled) {
            cleanup();
            resolve(null);
          }
        }, 400);
      },
      { once: true }
    );

    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Save Markdown source to disk using File System Access API or Blob `<a download>` fallback.
 * @param {string} content
 * @param {string} [suggestedName='presentation.md']
 * @param {FileSystemFileHandle | null} [existingHandle=null]
 * @returns {Promise<{ saved: boolean, name: string, fileHandle: FileSystemFileHandle | null }>}
 */
export async function saveMarkdownFile(
  content,
  suggestedName = 'presentation.md',
  existingHandle = null
) {
  const filename = sanitizeFilename(suggestedName);

  if (existingHandle && typeof existingHandle.createWritable === 'function') {
    const writable = await existingHandle.createWritable();
    await writable.write(content);
    await writable.close();
    return { saved: true, name: existingHandle.name || filename, fileHandle: existingHandle };
  }

  const canUsePicker =
    typeof window.showSaveFilePicker === 'function' &&
    !navigator.webdriver &&
    !/HeadlessChrome|Electron/i.test(navigator.userAgent || '');

  if (canUsePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: MARKDOWN_FILE_TYPES,
      });
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      return { saved: true, name: handle.name || filename, fileHandle: handle };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { saved: false, name: filename, fileHandle: null };
      }
    }
  }

  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { saved: true, name: filename, fileHandle: null };
}
