import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';

// =====================================================
// SECTION: APPLICATION CONFIGURATION
// =====================================================
export const rootDirectory = fileURLToPath(new URL('../../', import.meta.url));
const environmentFile = resolve(rootDirectory, '.env');
if (existsSync(environmentFile)) process.loadEnvFile(environmentFile);
export const config = {
  port: Number(process.env.PORT || 5050),
  host: process.env.HOST || '127.0.0.1',
  databasePath: resolve(rootDirectory, 'backend', process.env.DB_PATH || 'data/sfms.db'),
  // The default QR origin follows PORT unless an accessible LAN origin is supplied.
  baseUrl: (process.env.APP_BASE_URL || `http://127.0.0.1:${process.env.PORT || 5050}`).replace(/\/$/, ''),
  secureCookie: process.env.COOKIE_SECURE === 'true',
  frontendDirectory: resolve(rootDirectory, 'frontend/dist'),
};
