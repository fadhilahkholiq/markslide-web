/**
 * Direct client-side `.pdf` binary exporter.
 * Renders each slide sequentially offscreen at 2x resolution via SVG `<foreignObject>`,
 * transfers zero-copy RGBA buffers to `pdf.worker.js`, and saves the assembled PDF.
 */

import {
  buildExportSlideElement,
  getBaseCss,
  getSelfContainedKatexCss,
  getThemeCss,
  sanitizeExportFilename,
  saveExportBlob,
} from './exportHelpers.js';

const CANVAS_DIMS_1X = {
  '16:9': { width: 1280, height: 720 },
  '4:3': { width: 1024, height: 768 },
};

const SCALE_FACTOR = 2;

function escapeXmlCss(css) {
  return css.replace(/]]>/g, ']]&gt;');
}

async function ensureImagesDataUriSafe(slideEl) {
  const imgs = slideEl.querySelectorAll('img');
  await Promise.all(
    Array.from(imgs).map(async (img) => {
      const src = img.getAttribute('src') || '';
      if (!src || src.startsWith('data:')) return;
      try {
        const res = await fetch(src);
        const blob = await res.blob();
        const dataUri = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
        if (typeof dataUri === 'string') {
          img.setAttribute('src', dataUri);
        }
      } catch {
        img.removeAttribute('src');
      }
    })
  );
}

function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function renderSlideToRgbaBuffer(slide, config, totalSlides) {
  const ratio = config?.ratio === '4:3' ? '4:3' : '16:9';
  const baseDims = CANVAS_DIMS_1X[ratio];
  const outWidth = baseDims.width * SCALE_FACTOR;
  const outHeight = baseDims.height * SCALE_FACTOR;

  const slideEl = await buildExportSlideElement(slide, config, totalSlides, {
    inlineBase64: true,
  });
  await ensureImagesDataUriSafe(slideEl);

  const hasMath = Boolean(slideEl.querySelector('.katex'));
  const css = [
    '*,*::before,*::after{box-sizing:border-box}',
    getBaseCss(),
    getThemeCss(config?.theme || 'minimal-light'),
    hasMath ? getSelfContainedKatexCss() : '',
    '.slide-stage{margin:0!important;transform:none!important;box-shadow:none!important}',
  ]
    .filter(Boolean)
    .join('\n');

  const xhtml = new XMLSerializer().serializeToString(slideEl);
  const svgMarkup =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${outWidth}" height="${outHeight}" viewBox="0 0 ${outWidth} ${outHeight}">` +
    `<foreignObject x="0" y="0" width="${outWidth}" height="${outHeight}">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${baseDims.width}px;height:${baseDims.height}px;transform:scale(${SCALE_FACTOR});transform-origin:0 0;overflow:hidden;">` +
    `<style><![CDATA[${escapeXmlCss(css)}]]></style>` +
    xhtml +
    `</div></foreignObject></svg>`;

  // Data URI SVG avoids Chromium's cross-origin canvas tainting on blob: foreignObject SVGs
  const svgDataUri = `data:image/svg+xml;base64,${utf8ToBase64(svgMarkup)}`;

  const img = new Image();
  img.width = outWidth;
  img.height = outHeight;

  await new Promise((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`Failed to rasterize slide ${slide.index + 1}`));
    img.src = svgDataUri;
  });

  if (typeof img.decode === 'function') {
    await img.decode().catch(() => {});
  }

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas context unavailable');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outWidth, outHeight);
  ctx.drawImage(img, 0, 0, outWidth, outHeight);

  const imageData = ctx.getImageData(0, 0, outWidth, outHeight);
  return {
    width: outWidth,
    height: outHeight,
    buffer: imageData.data.buffer,
  };
}

function createAbortError() {
  const err = new Error('PDF export cancelled');
  err.name = 'AbortError';
  return err;
}

export async function exportBinaryPdf({ slides, config, onProgress, signal }) {
  if (!slides?.length) throw new Error('No slides to export');
  if (signal?.aborted) throw createAbortError();

  const ratio = config?.ratio === '4:3' ? '4:3' : '16:9';
  const jobId = Date.now();
  const worker = new Worker(new URL('../workers/pdf.worker.js', import.meta.url), {
    type: 'module',
  });

  function waitForMessage(expectedType) {
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        worker.removeEventListener('message', onMsg);
        worker.removeEventListener('error', onErr);
        signal?.removeEventListener('abort', onAbort);
      };

      const onAbort = () => {
        cleanup();
        worker.postMessage({ type: 'ABORT', jobId });
        worker.terminate();
        reject(createAbortError());
      };

      const onErr = (ev) => {
        cleanup();
        reject(new Error(ev.message || 'PDF worker error'));
      };

      const onMsg = (ev) => {
        const msg = ev.data;
        if (!msg || msg.jobId !== jobId) return;
        if (msg.type === 'ERROR') {
          cleanup();
          reject(new Error(msg.error || 'PDF generation failed'));
          return;
        }
        if (msg.type === expectedType) {
          cleanup();
          resolve(msg);
        }
      };

      if (signal?.aborted) {
        onAbort();
        return;
      }

      worker.addEventListener('message', onMsg);
      worker.addEventListener('error', onErr);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  try {
    const readyPromise = waitForMessage('READY');
    worker.postMessage({ type: 'INIT', jobId, ratio, totalSlides: slides.length });
    await readyPromise;

    for (let i = 0; i < slides.length; i++) {
      if (signal?.aborted) throw createAbortError();

      onProgress?.({ current: i + 1, total: slides.length, phase: 'rendering' });
      const frame = await renderSlideToRgbaBuffer(slides[i], config, slides.length);

      if (signal?.aborted) throw createAbortError();

      onProgress?.({ current: i + 1, total: slides.length, phase: 'encoding' });
      const frameDonePromise = waitForMessage('FRAME_DONE');
      worker.postMessage(
        {
          type: 'ADD_FRAME',
          jobId,
          index: i,
          width: frame.width,
          height: frame.height,
          buffer: frame.buffer,
        },
        [frame.buffer]
      );
      await frameDonePromise;
    }

    onProgress?.({ current: slides.length, total: slides.length, phase: 'packing' });
    const donePromise = waitForMessage('DONE');
    worker.postMessage({ type: 'FINALIZE', jobId });
    const doneMsg = await donePromise;

    const pdfBlob = new Blob([doneMsg.buffer], { type: 'application/pdf' });
    const filename = sanitizeExportFilename(config?.title, '.pdf');
    return saveExportBlob(pdfBlob, filename, 'PDF Document', 'application/pdf', '.pdf', {
      directDownload: true,
    });
  } finally {
    worker.terminate();
  }
}
