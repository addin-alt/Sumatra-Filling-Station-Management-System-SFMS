import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createConnection,createServer } from 'node:net';
import { mkdtempSync,rmSync,mkdirSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { rootDirectory } from '../src/config.js';
import { openDatabase } from '../src/database.js';

// =====================================================
// SECTION: ISOLATED PROCESS AND PORT VERIFICATION HELPERS
// =====================================================
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function freePort() {
  const server=createServer();
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const port=server.address().port;
  await new Promise(resolve=>server.close(resolve));return port;
}
function launch(script,env) {
  const child=spawn(process.execPath,[script],{cwd:rootDirectory,env:{...process.env,...env},stdio:['ignore','pipe','pipe','ipc']});
  let output='';
  child.stdout.on('data',data=>output+=data);child.stderr.on('data',data=>output+=data);
  const exited=new Promise(resolve=>child.once('exit',(code,signal)=>resolve({code,signal})));
  return {child,exited,output:()=>output};
}
async function ready(process,port) {
  const deadline=Date.now()+10000;
  while(Date.now()<deadline) {
    assert.equal(process.child.exitCode,null,process.output());
    try{if((await fetch(`http://127.0.0.1:${port}/api/health`,{signal:AbortSignal.timeout(1000)})).ok)return;}catch{}
    await delay(100);
  }
  assert.fail(`Server did not become ready: ${process.output()}`);
}
async function stop(process,signal) {
  if(globalThis.process.platform==='win32')process.child.send({type:'sfms:shutdown'});
  else process.child.kill(signal);
  let deadline;
  try {
    const result=await Promise.race([process.exited,new Promise((resolve,reject)=>{
      deadline=setTimeout(()=>reject(new Error(`Shutdown timed out: ${process.output()}`)),8000);
    })]);
    assert.equal(result.code,0,process.output());assert.equal(result.signal,null);
  }finally{clearTimeout(deadline);}
}
async function cleanup(process) {
  if(process && process.child.exitCode===null && process.child.signalCode===null) {
    process.child.kill('SIGKILL');await process.exited;
  }
}
async function assertPortReleased(port) {
  const server=createServer();
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  await new Promise(resolve=>server.close(resolve));
}

// =====================================================
// SECTION: PRODUCTION SIGNALS, SLOW CLIENTS AND DATABASE CLEANUP
// =====================================================
for(const signal of ['SIGINT','SIGTERM'])test(`Production ${signal} drains HTTP and closes SQLite without SIGKILL`,async()=>{
  const directory=mkdtempSync(join(tmpdir(),'sfms-lifecycle-'));
  const port=await freePort(),path=join(directory,'test.db');
  const process=launch('scripts/start.js',{DB_PATH:path,PORT:String(port),HOST:'127.0.0.1'});
  let socket;
  try {
    await ready(process,port);
    if(signal==='SIGTERM') {
      // An incomplete HTTP body used to keep server.close waiting indefinitely.
      socket=createConnection({port,host:'127.0.0.1'});
      await new Promise(resolve=>socket.once('connect',resolve));
      socket.write('POST /api/auth/login HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: 100\r\n\r\n{');
      await delay(50);
    }
    await stop(process,signal);
    assert.match(process.output(),/HTTP server and SQLite closed/);
    await assertPortReleased(port);
    const db=new DatabaseSync(path);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
  }finally{socket?.destroy();await cleanup(process);rmSync(directory,{recursive:true,force:true});}
});

// =====================================================
// SECTION: DEVELOPMENT SUPERVISOR AND CHILD CLEANUP
// =====================================================
for(const signal of ['SIGINT','SIGTERM'])test(`Development ${signal} releases backend, Vite and watchers`,async()=>{
  const directory=mkdtempSync(join(tmpdir(),'sfms-dev-lifecycle-'));
  const port=await freePort(),frontendPort=await freePort();
  const process=launch('scripts/dev.js',{DB_PATH:join(directory,'dev.db'),PORT:String(port),FRONTEND_PORT:String(frontendPort),HOST:'127.0.0.1'});
  try {
    await ready(process,port);
    const page=await fetch(`http://127.0.0.1:${frontendPort}`,{signal:AbortSignal.timeout(2000)});assert.equal(page.status,200);
    assert.equal((await fetch(`http://127.0.0.1:${frontendPort}/api/health`,{signal:AbortSignal.timeout(2000)})).status,200);
    const backendPid=Number(process.output().match(/SFMS process ID: (\d+)/)[1]);
    await stop(process,signal);
    assert.match(process.output(),/Watchers and child process closed/);
    assert.throws(()=>globalThis.process.kill(backendPid,0),{code:'ESRCH'});
    await assertPortReleased(port);await assertPortReleased(frontendPort);
  }finally{await cleanup(process);rmSync(directory,{recursive:true,force:true});}
});

test('Default port and QR origin are 5050; PORT and APP_BASE_URL remain configurable',async()=>{
  const run=async overrides=>{
    const script="import {config} from './backend/src/config.js'; console.log(JSON.stringify(config));";
    const child=spawn(process.execPath,['--input-type=module','-e',script],{cwd:rootDirectory,timeout:5000,env:{...process.env,PORT:'',APP_BASE_URL:'',...overrides}});
    let output='';child.stdout.on('data',data=>output+=data);
    assert.equal(await new Promise(resolve=>child.once('exit',resolve)),0);return JSON.parse(output);
  };
  const defaults=await run({});assert.equal(defaults.port,5050);assert.equal(defaults.baseUrl,'http://127.0.0.1:5050');
  assert.equal((await run({PORT:'5099'})).baseUrl,'http://127.0.0.1:5099');
  assert.equal((await run({PORT:'5099',APP_BASE_URL:'http://station.local:5099/'})).baseUrl,'http://station.local:5099');
});

// =====================================================
// SECTION: FRESH DATABASE INITIALIZATION ON THE PROJECT VOLUME
// =====================================================
test('Project-volume fresh and empty databases initialize and restart without resetting passwords',()=>{
  const parent=join(rootDirectory,'.temp');mkdirSync(parent,{recursive:true});
  const directory=mkdtempSync(join(parent,'sfms-volume-test-'));
  try {
    for(const name of ['fresh.db','empty.db']) {
      const path=join(directory,name);if(name==='empty.db')writeFileSync(path,'');
      let db=openDatabase(path);
      const password=db.prepare("SELECT password_hash FROM staff_users WHERE username='manager'").get().password_hash;
      assert.equal(db.prepare('SELECT COUNT(*) n FROM schema_migrations').get().n,4);
      db.close();db=openDatabase(path);
      assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
      assert.equal(db.prepare("SELECT password_hash FROM staff_users WHERE username='manager'").get().password_hash,password);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM fuel_sales').get().n,0);db.close();
    }
  }finally{rmSync(directory,{recursive:true,force:true});}
});
