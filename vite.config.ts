import { defineConfig } from 'vite';

// base './' keeps asset paths relative so the same build runs from a web host,
// an Android WebView / Capacitor shell, or a desktop wrapper (Electron/Tauri).
export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
