import { defineConfig } from 'vite';
// Wave 1 only: public build entry is deliberately gated by verifyManifest --stage release.
// Offline single-file transformation and worker entry are implemented in later waves.
export default defineConfig({
  base: './',
  build: { target:'es2022', sourcemap:false, outDir:'dist', emptyOutDir:true },
  esbuild: { jsx:'automatic' },
  worker: { format:'iife' },
});
