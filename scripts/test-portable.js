import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

// =====================================================
// SECTION: ISOLATED EXTRACTED MACOS RELEASE SMOKE TEST
// =====================================================
const archive = resolve('releases/SFMS-macOS-Apple-Silicon.zip');
const temporary = mkdtempSync(resolve(tmpdir(), 'sfms portable test '));
try {
  const unzip = spawnSync('ditto', ['-x', '-k', archive, temporary]);
  if (unzip.status !== 0) throw new Error(unzip.stderr.toString());
  const folder = resolve(temporary, 'SFMS');
  const resources = resolve(folder, 'Start SFMS.app/Contents/Resources');
  const launcher = resolve(folder, 'Start SFMS.app/Contents/MacOS/start');
  const node = resolve(resources, 'runtime/node');
  const script = resolve(resources, 'scripts/portable-launch.js');
  const data = resolve(temporary, 'Library/Application Support/SFMS Portable');
  const database = resolve(data, 'sfms.db');
  async function waitFor(url) {
    for (let i = 0; i < 80; i++) {
      try { const response = await fetch(`${url}/api/health`); if (response.ok) return; } catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error('Portable server did not become ready');
  }
  async function start() {
    const child = spawn(launcher, [], { cwd: '/', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: '5050', HOME: temporary } });
    let output = '';
    child.stdout.on('data', bytes => { output += bytes.toString(); });
    child.stderr.on('data', bytes => { output += bytes.toString(); });
    const lock = resolve(data, 'sfms-launch.json');
    let state;
    for (let i = 0; i < 80 && !state; i++) {
      try { state = JSON.parse(readFileSync(lock, 'utf8')); } catch {}
      if (!state) await new Promise(resolve => setTimeout(resolve, 100));
    }
    if (!state) throw new Error('Portable launcher did not create a lock');
    await waitFor(state.url);
    for (let i = 0; i < 80 && !output.includes('SFMS is ready at'); i++) await new Promise(resolve => setTimeout(resolve, 100));
    if (!output.includes('SFMS is ready at')) throw new Error(`Launcher did not report readiness: ${output}`);
    return { child, state };
  }
  const first = await start();
  const db = new DatabaseSync(database);
  if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('Database integrity check failed');
  if (db.prepare('SELECT count(*) AS n FROM schema_migrations').get().n !== 4) throw new Error('Not all migrations applied');
  db.close();
  const duplicate = spawnSync(node, [script], { cwd: '/', timeout: 5000, env: { ...process.env, SFMS_PORTABLE_DATA: data } });
  if (duplicate.status !== 0) throw new Error('Second launch failed');
  first.child.kill('SIGTERM');
  await new Promise(resolve => first.child.once('exit', resolve));
  const second = await start();
  const db2 = new DatabaseSync(database);
  if (db2.prepare('SELECT count(*) AS n FROM schema_migrations').get().n !== 4) throw new Error('Restart changed migrations');
  db2.close();
  second.child.kill('SIGTERM');
  await new Promise(resolve => second.child.once('exit', resolve));
  console.log('Portable macOS extraction, bundled runtime, startup, duplicate handling, persistence and shutdown passed.');
} finally { rmSync(temporary, { recursive: true, force: true }); }
