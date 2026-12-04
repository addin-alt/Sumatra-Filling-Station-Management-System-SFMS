import { readFileSync } from 'node:fs';
import { resolve,sep } from 'node:path';
import { rootDirectory } from '../config.js';

// =====================================================
// SECTION: LEGACY STATION ADDRESS DISPLAY
// =====================================================
// Preserve existing owner data; remove only the obsolete seed suffix in responses.
export function displayStation(station) {
  if (!station) return station;
  return { ...station, address: station.address.replace(/\s*·\s*University demonstration\s*$/i, '') };
}

// =====================================================
// SECTION: OFFICIAL LOGO FROM THE MASTER FRONTEND DOCUMENT
// =====================================================
export function stationBranding() {
  const frontend=resolve(rootDirectory,'frontend');
  const html=readFileSync(resolve(frontend,'index.html'),'utf8');
  const link=html.match(/<link\b[^>]*\bid="station-logo"[^>]*>/)?.[0];
  const href=link?.match(/\bhref="([^"]+)"/)?.[1];
  if(!href || !href.startsWith('/') || href.startsWith('//'))throw new Error('Define the local official logo in frontend/index.html.');
  const path=resolve(frontend,href.slice(1));
  if(!path.startsWith(frontend+sep))throw new Error('Official logo must remain inside the frontend folder.');
  const size=Number(html.match(/--station-logo-pdf-size:\s*([\d.]+)/)?.[1]);
  if(!Number.isFinite(size) || size<16 || size>100)throw new Error('Official PDF logo size must be 16–100 points.');
  return {image:readFileSync(path),size};
}
