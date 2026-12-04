import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, copyFileSync, cpSync, readdirSync, rmSync, statSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// =====================================================
// SECTION: OFFICIAL RUNTIME AND VERIFIED ARCHIVE DOWNLOAD
// =====================================================
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const version = '24.11.1';
const target = process.argv[2];
if (!['macos', 'windows', 'all'].includes(target)) throw new Error('Use macos, windows or all.');
const platforms = target === 'all' ? ['macos', 'windows'] : [target];
if (platforms.includes('windows') && process.platform !== 'win32')
  throw new Error('Windows EXE and ZIP must be built on a native Windows x64 runner.');
if (platforms.includes('macos') && (process.platform !== 'darwin' || process.arch !== 'arm64'))
  throw new Error('macOS ZIP must be built on an Apple Silicon Mac.');
const releases = resolve(root, 'releases');
mkdirSync(releases, { recursive: true });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed: ${url} (${response.status})`);
  return Buffer.from(await response.arrayBuffer());
}
function run(file, args, options = {}) {
  const result = spawnSync(file, args, { stdio: 'inherit', ...options });
  if (result.status !== 0) throw new Error(`${file} failed: ${result.error?.message || result.status}`);
}
const base = `https://nodejs.org/dist/v${version}`;
const sums = (await download(`${base}/SHASUMS256.txt`)).toString();

// =====================================================
// SECTION: FRONTEND AND ISOLATED PRODUCTION DEPENDENCIES
// =====================================================
run(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: resolve(root, 'frontend') });
for (const platform of platforms) {
  const work = mkdtempSync(resolve(tmpdir(), 'sfms-release-'));
  try {
    const app = resolve(work, 'SFMS');
    mkdirSync(app);
    for (const file of ['package.json', 'package-lock.json']) copyFileSync(resolve(root, file), resolve(app, file));
    for (const folder of ['backend', 'frontend', 'scripts']) mkdirSync(resolve(app, folder));
    copyFileSync(resolve(root, 'backend/package.json'), resolve(app, 'backend/package.json'));
    copyFileSync(resolve(root, 'frontend/package.json'), resolve(app, 'frontend/package.json'));
    const clean = path => !basename(path).startsWith('._') && basename(path) !== '.DS_Store';
    cpSync(resolve(root, 'backend/src'), resolve(app, 'backend/src'), { recursive: true, filter: clean });
    cpSync(resolve(root, 'backend/database'), resolve(app, 'backend/database'), { recursive: true, filter: clean });
    cpSync(resolve(root, 'frontend/dist'), resolve(app, 'frontend/dist'), { recursive: true,
      filter: clean });
    copyFileSync(resolve(root, 'scripts/portable-launch.js'), resolve(app, 'scripts/portable-launch.js'));
    const npmCli = process.env.npm_execpath || resolve(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
    run(process.execPath, [npmCli, 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: app });
    const notices = [];
    for (const name of readdirSync(resolve(app, 'node_modules'))) {
      if (name.startsWith('.')) continue;
      const packages = name.startsWith('@') ? readdirSync(resolve(app, 'node_modules', name)).map(child => `${name}/${child}`) : [name];
      for (const packageName of packages) {
        const folder = resolve(app, 'node_modules', packageName);
        const manifest = resolve(folder, 'package.json');
        if (!existsSync(manifest)) continue;
        const meta = JSON.parse(readFileSync(manifest, 'utf8'));
        notices.push(`${meta.name || packageName} ${meta.version || ''}: ${JSON.stringify(meta.license || 'See package license file')}`);
      }
    }
    writeFileSync(resolve(app, 'THIRD-PARTY-NOTICES.txt'), notices.sort().join('\n') + '\n');
    const archive = platform === 'macos' ? `node-v${version}-darwin-arm64.tar.gz` : `node-v${version}-win-x64.zip`;
    const expected = sums.match(new RegExp(`^([a-f0-9]{64})  ${archive.replaceAll('.', '\\.')}\\s*$`, 'm'))?.[1];
    if (!expected) throw new Error(`Official checksum missing for ${archive}`);
    const bytes = await download(`${base}/${archive}`);
    if (sha(bytes) !== expected) throw new Error(`Checksum mismatch: ${archive}`);
    const downloaded = resolve(work, archive);
    writeFileSync(downloaded, bytes);
    const extracted = resolve(work, 'runtime-extract');
    mkdirSync(extracted);
    if (platform === 'macos') run('tar', ['-xzf', downloaded, '-C', extracted]);
    else run('tar', ['-xf', downloaded, '-C', extracted]);
    const runtimeRoot = resolve(extracted, readdirSync(extracted).find(name => name.startsWith('node-v')));
    mkdirSync(resolve(app, 'runtime'));
    copyFileSync(resolve(runtimeRoot, platform === 'macos' ? 'bin/node' : 'node.exe'), resolve(app, 'runtime', platform === 'macos' ? 'node' : 'node.exe'));
    if ((platform === 'macos' && process.platform === 'darwin' && process.arch === 'arm64') || (platform === 'windows' && process.platform === 'win32' && process.arch === 'x64'))
      run(resolve(app, 'runtime', platform === 'macos' ? 'node' : 'node.exe'), ['-e', "require('node:sqlite'); console.log(process.version)"]);
    const dataLocation = platform === 'macos' ? '~/Library/Application Support/SFMS Portable/sfms.db' : 'Data\\sfms.db';
    const readme = `SFMS portable (${platform}), Node ${version}. Double-click the launcher. ${dataLocation} is created on first use and retained on restart. Stop using Stop SFMS. Payments and fueling are simulations. Localhost QR links work only on this computer. No signing/notarization is included.\n`;
    writeFileSync(resolve(app, 'Read Me.txt'), readme);
    if (platform === 'macos') {
      const bundle = resolve(app, 'Start SFMS.app/Contents');
      mkdirSync(resolve(bundle, 'MacOS'), { recursive: true });
      const resources = resolve(bundle, 'Resources');
      mkdirSync(resources);
      for (const name of ['backend', 'frontend', 'node_modules', 'runtime', 'scripts', 'package.json', 'package-lock.json'])
        renameSync(resolve(app, name), resolve(resources, name));
      writeFileSync(resolve(bundle, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>CFBundleName</key><string>SFMS</string><key>CFBundleIdentifier</key><string>edu.sfms.portable</string><key>CFBundleExecutable</key><string>start</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>`);
      const launcher = resolve(bundle, 'MacOS/start');
      writeFileSync(launcher, '#!/bin/sh\nHERE="$(CDPATH= cd -- "$(dirname -- "$0")/../Resources" && pwd)"\nexport SFMS_PORTABLE_DATA="$HOME/Library/Application Support/SFMS Portable"\nexec "$HERE/runtime/node" "$HERE/scripts/portable-launch.js"\n', { mode: 0o755 });
      writeFileSync(resolve(app, 'Stop SFMS.command'), '#!/bin/sh\nHERE="$(CDPATH= cd -- "$(dirname -- "$0")/Start SFMS.app/Contents/Resources" && pwd)"\nexport SFMS_PORTABLE_DATA="$HOME/Library/Application Support/SFMS Portable"\n"$HERE/runtime/node" "$HERE/scripts/portable-launch.js" --stop\n', { mode: 0o755 });
      writeFileSync(resolve(app, 'Start SFMS.command'), '#!/bin/sh\nHERE="$(CDPATH= cd -- "$(dirname -- "$0")/Start SFMS.app/Contents/Resources" && pwd)"\nexport SFMS_PORTABLE_DATA="$HOME/Library/Application Support/SFMS Portable"\n"$HERE/runtime/node" "$HERE/scripts/portable-launch.js"\n', { mode: 0o755 });
    } else {
      writeFileSync(resolve(app, 'Start SFMS.bat'), '@echo off\r\ncd /d "%~dp0"\r\n"%~dp0runtime\\node.exe" "%~dp0scripts\\portable-launch.js"\r\npause\r\n');
      writeFileSync(resolve(app, 'Stop SFMS.bat'), '@echo off\r\n"%~dp0runtime\\node.exe" "%~dp0scripts\\portable-launch.js" --stop\r\n');
      if (process.platform === 'win32') run('cl', ['/nologo', '/O2', '/MT', '/W3', '/DUNICODE', '/D_UNICODE', resolve(root, 'distribution/windows/launcher.c'), '/link', '/SUBSYSTEM:WINDOWS', `/OUT:${resolve(app, 'Start SFMS.exe')}`], { cwd: work });
    }
    const forbidden = ['sfms.db', '.env', '.DS_Store'];
    function audit(path) { for (const name of readdirSync(path)) { if (forbidden.includes(name) || name.startsWith('._')) throw new Error(`Private/metadata file in release: ${name}`); const child = resolve(path, name); if (statSync(child).isDirectory()) audit(child); } }
    audit(app);
    const output = resolve(releases, platform === 'macos' ? 'SFMS-macOS-Apple-Silicon.zip' : 'SFMS-Windows-x64.zip');
    if (platform === 'macos') run('ditto', ['-c', '-k', '--keepParent', '--norsrc', app, output]);
    else run('tar', ['-a', '-c', '-f', output, '-C', work, 'SFMS']);
    console.log(`${basename(output)} ${statSync(output).size} bytes SHA256 ${sha(readFileSync(output))}`);
  } finally { rmSync(work, { recursive: true, force: true }); }
}
const outputs = platforms.map(platform => resolve(releases, platform === 'macos' ? 'SFMS-macOS-Apple-Silicon.zip' : 'SFMS-Windows-x64.zip'));
writeFileSync(resolve(releases, 'SHA256SUMS.txt'), outputs.map(path => `${sha(readFileSync(path))}  ${basename(path)}`).join('\n') + '\n');
