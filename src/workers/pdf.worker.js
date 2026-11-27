/**
 * Binary PDF assembly Web Worker.
 * Encodes transferred RGBA slide frames with `@jsquash/jpeg` (MozJPEG WASM, quality 92)
 * and packs exact landscape pages via `pdf-lib`.
 */

import { PDFDocument } from 'pdf-lib';
import encodeJpeg, { init as initJpeg } from '@jsquash/jpeg/encode.js';
import mozjpegWasmUrl from '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?url';

const PAGE_DIMS_PT = {
  '16:9': { width: 960, height: 540 },
  '4:3': { width: 768, height: 576 },
};

let wasmInitPromise = null;
/** @type {Map<number, { pdfDoc: PDFDocument, pageDims: { width: number, height: number } }>} */
const activeJobs = new Map();

function ensureJpegCodec() {
  if (!wasmInitPromise) {
    wasmInitPromise = initJpeg(undefined, {
      locateFile: () => mozjpegWasmUrl,
    });
  }
  return wasmInitPromise;
}

self.addEventListener('message', async (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;

  const jobId = Number(msg.jobId) || 0;

  if (msg.type === 'ABORT') {
    activeJobs.delete(jobId);
    return;
  }

  if (msg.type === 'INIT') {
    try {
      await ensureJpegCodec();
      const pdfDoc = await PDFDocument.create();
      const ratio = msg.ratio === '4:3' ? '4:3' : '16:9';
      activeJobs.set(jobId, {
        pdfDoc,
        pageDims: PAGE_DIMS_PT[ratio],
      });
      self.postMessage({ type: 'READY', jobId });
    } catch (err) {
      activeJobs.delete(jobId);
      self.postMessage({
        type: 'ERROR',
        jobId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (msg.type === 'ADD_FRAME') {
    const job = activeJobs.get(jobId);
    if (!job) return;

    try {
      await ensureJpegCodec();
      const rgba = new Uint8ClampedArray(msg.buffer);
      const imageData = {
        data: rgba,
        width: msg.width,
        height: msg.height,
      };

      const jpegBuffer = await encodeJpeg(imageData, { quality: 92 });
      const jpgImage = await job.pdfDoc.embedJpg(new Uint8Array(jpegBuffer));

      const { width, height } = job.pageDims;
      const page = job.pdfDoc.addPage([width, height]);
      page.drawImage(jpgImage, { x: 0, y: 0, width, height });

      self.postMessage({ type: 'FRAME_DONE', jobId, index: msg.index });
    } catch (err) {
      activeJobs.delete(jobId);
      self.postMessage({
        type: 'ERROR',
        jobId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (msg.type === 'FINALIZE') {
    const job = activeJobs.get(jobId);
    if (!job) return;
    activeJobs.delete(jobId);

    try {
      const pdfBytes = await job.pdfDoc.save();
      const outBuffer =
        pdfBytes.byteOffset === 0 && pdfBytes.byteLength === pdfBytes.buffer.byteLength
          ? pdfBytes.buffer
          : pdfBytes.slice().buffer;

      self.postMessage({ type: 'DONE', jobId, buffer: outBuffer }, [outBuffer]);
    } catch (err) {
      self.postMessage({
        type: 'ERROR',
        jobId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
});
