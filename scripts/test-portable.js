import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { DatabaseSync } from 'node:sqlite';

// =====================================================
// SECTION: ISOLATED NATIVE EXTRACTED-RELEASE SMOKE TEST
// =====================================================
const target = process.argv[2] || (process.platform === 'win32' ? 'windows' : 'macos');
if ((target === 'windows') !== (process.platform === 'win32')) throw new Error('Run the smoke test on its native target platform.');
const archive = resolve('releases', target === 'windows' ? 'SFMS-Windows-x64.zip' : 'SFMS-macOS-Apple-Silicon.zip');
const temporary = mkdtempSync(resolve(tmpdir(), 'sfms portable test '));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const run = (command, args, options = {}) => new Promise((ok, fail) => {
  const child = spawn(command, args, { stdio: 'pipe', ...options });
  let output = '';
  child.stdout?.on('data', bytes => output += bytes);
  child.stderr?.on('data', bytes => output += bytes);
  child.once('error', fail);
  child.once('exit', code => code === 0 ? ok(output) : fail(new Error(`${command} failed: ${output}`)));
});
try {
  const unpack = target === 'windows'
    ? spawnSync('tar', ['-xf', archive, '-C', temporary])
    : spawnSync('ditto', ['-x', '-k', archive, temporary]);
  if (unpack.status !== 0) throw new Error(unpack.stderr.toString());
  const folder = resolve(temporary, 'SFMS');
  const root = target === 'windows' ? folder : resolve(folder, 'Start SFMS.app/Contents/Resources');
  const runtime = resolve(root, 'runtime', target === 'windows' ? 'node.exe' : 'node');
  const script = resolve(root, 'scripts/portable-launch.js');
  const launcher = target === 'windows' ? resolve(folder, 'Start SFMS.exe') : resolve(folder, 'Start SFMS.app/Contents/MacOS/start');
  const data = target === 'windows' ? resolve(folder, 'Data') : resolve(temporary, 'Library/Application Support/SFMS Portable');
  const database = resolve(data, 'sfms.db');
  const lock = resolve(data, 'sfms-launch.json');
  const env = { ...process.env, HOME: temporary, SFMS_PORTABLE_DATA: data };
  await run(runtime, ['-e', "require('node:sqlite'); console.log(process.version)"], { cwd: '/' });
  async function waitFor(check, message) {
    for (let i = 0; i < 100; i++) {
      if (await check()) return;
      await pause(100);
    }
    throw new Error(message);
  }
  async function start() {
    const child = spawn(launcher, [], { cwd: '/', stdio: ['ignore', 'pipe', 'pipe'], env });
    let output = '';
    child.stdout?.on('data', bytes => output += bytes);
    child.stderr?.on('data', bytes => output += bytes);
    let state;
    await waitFor(() => {
      try { state = JSON.parse(readFileSync(lock, 'utf8')); return Boolean(state.url); } catch { return false; }
    }, `Portable launcher did not create a lock: ${output}`);
    await waitFor(async () => {
      try {
        const response = await fetch(`${state.url}/api/health`, { signal: AbortSignal.timeout(500) });
        return response.ok && (await response.json()).data?.database === true;
      } catch { return false; }
    }, `Portable server did not become ready: ${output}`);
    if (target === 'macos') await waitFor(() => output.includes('SFMS is ready at'), `Launcher did not report readiness: ${output}`);
    return { child, state, output: () => output };
  }
  async function stop(running) {
    const { state } = running;
    await run(runtime, [script, '--stop'], { cwd: '/', env });
    await waitFor(() => !existsSync(lock), 'Portable launcher did not remove its lock after shutdown');
    if (target === 'macos') {
      await waitFor(() => running.output().includes('HTTP server and SQLite closed'), 'Packaged server did not confirm graceful shutdown');
      if (running.child.exitCode === null) await new Promise(ok => running.child.once('exit', ok));
    }
    await waitFor(async () => { try { await fetch(`${state.url}/api/health`, { signal: AbortSignal.timeout(200) }); return false; } catch { return true; } }, 'HTTP port remained open');
    const listener = createServer();
    await new Promise((ok, fail) => { listener.once('error', fail); listener.listen(Number(new URL(state.url).port), '127.0.0.1', ok); });
    await new Promise(ok => listener.close(ok));
  }
  const first = await start();
  const stationResponse = await fetch(`${first.state.url}/api/public/station`);
  const station = (await stationResponse.json()).data.station;
  if (station.address !== 'Dhaka, Bangladesh') throw new Error(`Unexpected packaged station address: ${station.address}`);
  const db = new DatabaseSync(database, { readOnly: true });
  if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('Database integrity check failed');
  if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Foreign-key check failed');
  if (db.prepare('SELECT count(*) AS n FROM schema_migrations').get().n !== 4) throw new Error('Not all migrations applied');
  const passwordHash = db.prepare("SELECT password_hash FROM staff_users WHERE username='manager'").get().password_hash;
  db.close();
  await run(target === 'windows' ? launcher : runtime, target === 'windows' ? [] : [script], { cwd: '/', env });
  await stop(first);
  const second = await start();
  const db2 = new DatabaseSync(database, { readOnly: true });
  if (db2.prepare('SELECT count(*) AS n FROM schema_migrations').get().n !== 4) throw new Error('Restart changed migrations');
  if (db2.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('Restart integrity check failed');
  if (db2.prepare("SELECT password_hash FROM staff_users WHERE username='manager'").get().password_hash !== passwordHash) throw new Error('Password changed across restart');
  db2.close();
  await stop(second);
  console.log(`Portable ${target} extraction, bundled runtime, startup, duplicate handling, persistence and graceful shutdown passed.`);
} finally { rmSync(temporary, { recursive: true, force: true }); }
