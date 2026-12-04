import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { connect } from 'node:net';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, openSync, readFileSync, unlinkSync, writeFileSync, closeSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// =====================================================
// SECTION: PORTABLE PATHS AND SINGLE-INSTANCE LOCK
// =====================================================
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const data = process.env.SFMS_PORTABLE_DATA || resolve(root, 'Data');
mkdirSync(data, { recursive: true });
const lock = resolve(data, 'sfms-launch.json');
function alive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }
if (existsSync(lock)) {
  try {
    const prior = JSON.parse(readFileSync(lock, 'utf8'));
    if (prior.data === data && alive(prior.pid)) {
      if (process.argv.includes('--stop')) {
        if (process.platform === 'win32') {
          if (!prior.control || !prior.token) throw new Error('This SFMS instance has no private shutdown channel.');
          await new Promise((ok, fail) => {
            const socket = connect(prior.control);
            socket.setTimeout(8000, () => socket.destroy(new Error('Shutdown timed out')));
            socket.once('connect', () => socket.end(`${prior.token}\n`));
            socket.once('end', ok);
            socket.once('error', fail);
          });
        } else process.kill(prior.pid, 'SIGTERM');
        process.exit(0);
      }
      const opener = process.platform === 'win32' ? 'cmd' : 'open';
      const args = process.platform === 'win32' ? ['/c', 'start', '', prior.url] : [prior.url];
      spawn(opener, args, { stdio: 'ignore' }).unref();
      process.exit(0);
    }
    if (alive(prior.pid)) throw new Error('A different process owns the portable launcher lock.');
    unlinkSync(lock);
  } catch (error) { if (existsSync(lock)) throw error; }
}
if (process.argv.includes('--stop')) process.exit(0);
const lockFd = openSync(lock, 'wx', 0o600);

// =====================================================
// SECTION: LOOPBACK PORT AND BUNDLED SERVER
// =====================================================
const preferred = Number(process.env.PORT || 5050);
async function choosePort(port) {
  return new Promise((ok, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(port, '127.0.0.1', () => { const selected = probe.address()?.port; probe.close(() => selected ? ok(selected) : fail(new Error('Cannot select a local port'))); });
  });
}
let port;
try { port = await choosePort(preferred); }
catch (error) { if (error.code !== 'EADDRINUSE') throw error; port = await choosePort(0); }
const url = `http://127.0.0.1:${port}`;
const runtime = resolve(root, 'runtime', process.platform === 'win32' ? 'node.exe' : 'node');
const child = spawn(runtime, [resolve(root, 'backend/src/server.js')], {
  cwd: root, stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), APP_BASE_URL: url, DB_PATH: resolve(data, 'sfms.db') }
});
const token = randomBytes(24).toString('hex');
const control = process.platform === 'win32' ? `\\\\.\\pipe\\sfms-${randomBytes(12).toString('hex')}` : null;
let controlServer;
if (control) {
  controlServer = createServer({ allowHalfOpen: true }, socket => {
    let input = '';
    socket.setTimeout(8000, () => socket.destroy());
    socket.on('data', bytes => { input = (input + bytes.toString()).slice(-256); });
    socket.on('end', () => {
      if (input.trim() !== token) { socket.destroy(); return; }
      stop();
      if (child.exitCode !== null) socket.end();
      else child.once('exit', () => socket.end());
    });
  });
  await new Promise((ok, fail) => {
    controlServer.once('error', fail);
    controlServer.listen(control, ok);
  });
}
writeFileSync(lockFd, JSON.stringify({ root, data, pid: process.pid, url, control, token })); closeSync(lockFd);
let stopped = false;
function stop() { if (stopped) return; stopped = true; if (child.exitCode === null && child.connected) child.send({ type: 'sfms:shutdown' }); }
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop);
child.on('error', error => { console.error('SFMS could not start:', error.message); stop(); });
child.on('exit', code => { controlServer?.close(); try { unlinkSync(lock); } catch {} process.exitCode = code || 0; });

// =====================================================
// SECTION: VERIFIED READINESS AND DEFAULT BROWSER
// =====================================================
try {
  let ready = false;
  for (let attempt = 0; attempt < 80 && child.exitCode === null; attempt++) {
    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(500) });
      const body = await response.json();
      if (response.ok && body.data?.database === true) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!ready) throw new Error('SFMS did not become ready within 20 seconds. Check the startup messages.');
  const opener = process.platform === 'win32' ? 'cmd' : 'open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  spawn(opener, args, { stdio: 'ignore' }).unref();
  console.log(`SFMS is ready at ${url}. Close this launcher or use Stop SFMS to shut down safely.`);
} catch (error) { console.error(error.message); stop(); process.exitCode = 1; }
