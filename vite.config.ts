import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the built site works from any folder, such as GitHub Pages.
  base: './',
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: ['index.html', 'watch.html'] },
  },
});
