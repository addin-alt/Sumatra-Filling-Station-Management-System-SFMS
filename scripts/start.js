import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { rootDirectory, config } from '../backend/src/config.js';
// =====================================================
// SECTION: PRODUCTION BUILD AND APPLICATION STARTUP
// =====================================================
if (!existsSync(resolve(config.frontendDirectory, 'index.html'))) {
  const build = spawn(process.execPath, [resolve(rootDirectory, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: resolve(rootDirectory, 'frontend'), stdio: 'inherit' });
  let interrupted=false;
  const stop=()=>{interrupted=true;build.kill('SIGTERM');};
  for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,stop);
  const code=await new Promise(resolve=>{
    build.once('error',error=>{console.error(error.message);resolve(1);});
    build.once('exit',code=>resolve(code ?? 1));
  });
  for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.off(signal,stop);
  if(interrupted || code!==0)process.exit(interrupted?0:code);
}
await import('../backend/src/server.js');
