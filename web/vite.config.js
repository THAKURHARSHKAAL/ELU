import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The test APK can run the server code on the phone, with these stand-ins for Node's modules.
const test = process.env.VITE_TEST_BUILD === '1';
const shims = fileURLToPath(new URL('./src/demo/shims.js', import.meta.url));

export default defineConfig({
  plugins: [react()],
  ...(test && {
    resolve: { alias: ['node:crypto', 'node:fs', 'node:path', 'node:url', 'express', 'better-sqlite3', 'livekit-server-sdk'].map((find) => ({ find, replacement: shims })) },
    define: { 'process.env': '({})' },
    build: { outDir: 'dist-test' },
  }),
  server: { proxy: { '/api': 'http://localhost:3000', '/socket.io': { target: 'http://localhost:3000', ws: true } } },
});
