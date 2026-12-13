import { defineConfig } from 'vite';
import pwa from './vite.pwa.js';
import { versionDefine } from './vite.version.js';
export default defineConfig({
  base: './',
  define: versionDefine(),
  publicDir: 'assets', // assets/img, assets/audio se kopírují do kořene buildu
  plugins: [pwa()],
  build: { target: 'es2019', outDir: 'dist', assetsInlineLimit: 0 },
  server: { host: true, port: 5173 },
});
