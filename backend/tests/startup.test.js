import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync,rmSync,existsSync,renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join,resolve } from 'node:path';
import { rootDirectory } from '../src/config.js';
import { randomBytes } from 'node:crypto';

// =====================================================
// SECTION: DOCUMENTED STARTUP AND PRODUCTION SPA SMOKE TEST
// =====================================================
test('36 npm start serves production frontend and preserves its database after restart',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'sfms-startup-'));
  const port=await new Promise(resolve=>{const server=createServer().listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});});
  const shutdownToken=randomBytes(24).toString('hex');
  const env={...process.env,DB_PATH:join(directory,'persistent.db'),PORT:String(port),HOST:'127.0.0.1',DEMO_MANAGER_PASSWORD:'Manager@12345',SFMS_SHUTDOWN_TOKEN:shutdownToken};
  const npm=process.env.npm_execpath;
  assert.ok(npm,'Run with npm test to verify the npm start command.');
  let child,output='';
  const start=async()=>{
    child=spawn(process.execPath,[npm,'start'],{cwd:rootDirectory,env,stdio:['pipe','pipe','pipe']});
    child.stdout.on('data',b=>{output+=b;});child.stderr.on('data',b=>{output+=b;});
    const deadline=Date.now()+15000;
    while(Date.now()<deadline){
      if(child.exitCode!==null)assert.fail(`Startup failed: ${output}`);
      try{const response=await fetch(`http://127.0.0.1:${port}/api/health`,{signal:AbortSignal.timeout(1000)});if(response.ok)return;}catch{}
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    assert.fail(`Startup did not become ready: ${output}`);
  };
  const stop=async()=>{
    if(!child||child.exitCode!==null)return;
    // npm inherits stdin for its Node child. This private token requests actual
    // HTTP/SQLite shutdown on Windows, where process.kill(SIGTERM) is forceful.
    child.stdin.write(`${shutdownToken}\n`);
    await new Promise((resolve,reject)=>{
      if(child.exitCode!==null)return resolve();
      const deadline=setTimeout(()=>{child.kill();reject(new Error(`npm start did not stop gracefully: ${output}`));},7000);
      child.once('exit',()=>{clearTimeout(deadline);resolve();});
    });
    assert.match(output,/HTTP server and SQLite closed/);
    assert.equal(child.exitCode,0,`npm start exited abnormally: ${output}`);
  };
  const dist=resolve(rootDirectory,'frontend/dist'),saved=resolve(rootDirectory,'frontend/dist-startup-test');
  let moved=false;
  try{
    // Explicitly test the automatic missing-build path, restoring the original build afterward.
    if(existsSync(dist)){assert.ok(!existsSync(saved),'A previous startup test build backup must be inspected.');renameSync(dist,saved);moved=true;}
    await start();
    assert.match(output,/vite.*building|building.*production/);
    assert.ok(existsSync(resolve(dist,'index.html')));
    const page=await fetch(`http://127.0.0.1:${port}/app/reports`);const html=await page.text();assert.equal(page.status,200);assert.match(html,/data-page-host/);assert.doesNotMatch(html,/<div id="root">/);
    const login=await fetch(`http://127.0.0.1:${port}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json','X-SFMS-Request':'1'},body:JSON.stringify({username:'manager',password:'Manager@12345'})});
    assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
    await stop();await start();
    const me=await fetch(`http://127.0.0.1:${port}/api/auth/me`,{headers:{Cookie:cookie}});assert.equal(me.status,200);
    assert.ok(existsSync(env.DB_PATH));
  }finally{
    await stop();
    if(moved){rmSync(dist,{recursive:true,force:true});renameSync(saved,dist);}
    rmSync(directory,{recursive:true,force:true});
  }
});
