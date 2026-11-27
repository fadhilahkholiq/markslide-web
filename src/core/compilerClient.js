/**
 * Main-Thread RPC bridge to `compiler.worker.js`.
 * Enforces monotonically increasing jobId latest-wins semantics and runs
 * mandatory Main-Thread DOMPurify sanitization on all compiled slide HTML.
 */

import { sanitizeSlideHtml } from './sanitizer.js';

export class CompilerClient {
  constructor() {
    /** @type {Worker | null} */
    this.worker = null;
    this.latestJobId = 0;
    /** @type {Map<number, { resolve: Function, reject: Function }>} */
    this.pending = new Map();
  }

  ensureWorker() {
    if (this.worker) return this.worker;

    this.worker = new Worker(
      new URL('../workers/compiler.worker.js', import.meta.url),
      { type: 'module' }
    );

    this.worker.addEventListener('message', (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      const jobId = msg.jobId;
      const entry = this.pending.get(jobId);
      if (!entry) return;
      this.pending.delete(jobId);

      if (jobId < this.latestJobId) {
        entry.resolve({ stale: true, jobId });
        return;
      }

      if (msg.type === 'COMPILE_ERROR') {
        entry.reject(new Error(msg.error || 'Slide compilation failed'));
        return;
      }

      if (msg.type === 'COMPILED') {
        const sanitizedSlides = msg.slides.map((slide) => ({
          ...slide,
          html: sanitizeSlideHtml(slide.html),
        }));

        entry.resolve({
          stale: false,
          jobId,
          config: msg.config,
          slides: sanitizedSlides,
          stats: msg.stats,
        });
      }
    });

    this.worker.addEventListener('error', (event) => {
      const err = new Error(event.message || 'Compiler worker error');
      for (const [, entry] of this.pending) {
        entry.reject(err);
      }
      this.pending.clear();
    });

    return this.worker;
  }

  /**
   * Compile raw Markdown off the main thread.
   * Supersedes any in-flight older job (older promises resolve with `{ stale: true }`).
   *
   * @param {string} markdown
   * @returns {Promise<{
   *   stale: boolean,
   *   jobId: number,
   *   config?: object,
   *   slides?: Array<object>,
   *   stats?: object
   * }>}
   */
  compile(markdown) {
    const worker = this.ensureWorker();
    const jobId = ++this.latestJobId;

    // Immediately settle older in-flight jobs as stale so callers don't hang
    for (const [pendingId, entry] of this.pending) {
      if (pendingId < jobId) {
        this.pending.delete(pendingId);
        entry.resolve({ stale: true, jobId: pendingId });
      }
    }

    return new Promise((resolve, reject) => {
      this.pending.set(jobId, { resolve, reject });
      worker.postMessage({ type: 'COMPILE', jobId, markdown });
    });
  }

  clearCache() {
    if (this.worker) {
      this.worker.postMessage({ type: 'CLEAR_CACHE' });
    }
  }

  terminate() {
    for (const [jobId, entry] of this.pending) {
      entry.resolve({ stale: true, jobId });
    }
    this.pending.clear();

    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}

export const compilerClient = new CompilerClient();
