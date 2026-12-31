import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the site works under /<repo-name>/ on GitHub Pages.
  base: './',
  build: { target: 'safari26', sourcemap: false },
});
