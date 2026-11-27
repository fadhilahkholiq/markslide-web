import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

function manualChunks(rawId) {
  const id = rawId.replace(/\\/g, '/');
  if (!id.includes('node_modules')) return undefined;

  if (id.includes('/katex/')) return 'vendor-katex';
  if (id.includes('/dompurify/')) return 'vendor-dompurify';
  if (id.includes('/markdown-it')) return 'vendor-markdown';
  if (id.includes('/pdf-lib/')) return 'vendor-pdf-lib';
  if (id.includes('/@jsquash/jpeg/')) return 'vendor-jsquash-jpeg';
  if (id.includes('/idb/')) return 'vendor-idb';

  if (id.includes('/@shikijs/langs/')) {
    const match = id.match(/@shikijs\/langs\/dist\/([^/]+)\.mjs/);
    return match ? `shiki-lang-${match[1]}` : 'vendor-shiki-langs';
  }
  if (id.includes('/@shikijs/themes/')) {
    const match = id.match(/@shikijs\/themes\/dist\/([^/]+)\.mjs/);
    return match ? `shiki-theme-${match[1]}` : 'vendor-shiki-themes';
  }
  if (id.includes('/shiki/') || id.includes('/@shikijs/')) {
    return 'vendor-shiki-core';
  }

  return undefined;
}

export default defineConfig({
  plugins: [tailwindcss()],
  optimizeDeps: {
    exclude: ['@jsquash/jpeg'],
  },
  worker: {
    format: 'es',
    rollupOptions: {
      output: {
        manualChunks,
      },
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        presenter: resolve(__dirname, 'presenter.html'),
        docs: resolve(__dirname, 'docs.html'),
      },
      output: {
        manualChunks,
      },
    },
  },
});
