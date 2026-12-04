import { spawn } from 'node:child_process';
import { rootDirectory } from '../backend/src/config.js';
import { resolve } from 'node:path';
import { watch } from 'node:fs';
import { createServer } from 'vite';
// =====================================================
// SECTION: CROSS PLATFORM DEVELOPMENT STARTUP
// =====================================================
let backend,vite,watcher,restartTimer,stopping=false,restarting=false;
function startBackend() {
  backend=spawn(process.execPath,['backend/src/server.js'],{cwd:rootDirectory,stdio:['inherit','inherit','inherit','ipc']});
  backend.once('error',error=>{console.error(error.message);stop(1);});
  backend.once('exit',code=>{if(!restarting&&!stopping)stop(code || 0);});
}
async function stopBackend() {
  if(!backend || backend.exitCode!==null || backend.signalCode!==null)return;
  const child=backend;
  await new Promise(resolve=>{
    const deadline=setTimeout(()=>{console.error('Backend did not stop within six seconds.');child.kill('SIGKILL');},6000);
    child.once('exit',()=>{clearTimeout(deadline);resolve();});
    if(child.connected)child.send({type:'sfms:shutdown'});
    else child.kill('SIGTERM');
  });
}
async function stop(code=0) {
  if(stopping)return;
  stopping=true;
  clearTimeout(restartTimer);watcher?.close();
  await Promise.all([stopBackend(),vite?.close()]);
  process.exitCode=code;
  console.log('SFMS development stopped. Watchers and child process closed.');
  if(process.connected)process.disconnect();
}
for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,()=>stop());
process.on('message',message=>{if(message?.type==='sfms:shutdown')stop();});

// =====================================================
// SECTION: SINGLE BACKEND RESTART AND FRONTEND WATCHER LIFECYCLE
// =====================================================
try {
  vite=await createServer({root:resolve(rootDirectory,'frontend'),configFile:resolve(rootDirectory,'frontend/vite.config.js')});
  if(stopping)await vite.close();
  else {
    await vite.listen();vite.printUrls();
    if(stopping)await vite.close();
    else {
      startBackend();
      watcher=watch(resolve(rootDirectory,'backend/src'),{recursive:true},(event,file)=>{
        if(stopping || !file?.endsWith('.js'))return;
        clearTimeout(restartTimer);
        restartTimer=setTimeout(async()=>{
          if(stopping || restarting)return;
          restarting=true;
          await stopBackend();
          if(!stopping)startBackend();
          restarting=false;
        },200);
      });
    }
  }
}catch(error){console.error(error.message);await stop(1);}
