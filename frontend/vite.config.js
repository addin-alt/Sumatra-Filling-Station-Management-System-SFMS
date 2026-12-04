import { defineConfig } from 'vite';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const environmentFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(environmentFile)) process.loadEnvFile(environmentFile);

// =====================================================
// SECTION: FRONTEND AND BACKEND COMMUNICATION
// =====================================================
export default defineConfig({
  server: { host: process.env.HOST || '127.0.0.1', port: Number(process.env.FRONTEND_PORT || 5173), strictPort: true,
    proxy: { '/api': `http://127.0.0.1:${process.env.PORT || 5050}` } },
});
