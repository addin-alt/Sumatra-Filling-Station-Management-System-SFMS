import { openDatabase } from './database.js';
import { createApp } from './app.js';
import { config } from './config.js';

// =====================================================
// SECTION: SERVER STARTUP AND GRACEFUL SHUTDOWN
// =====================================================
const db=openDatabase();
const server=createApp(db).listen(config.port,config.host,()=>{
  console.log(`SFMS listening on http://${config.host}:${config.port}`);
  console.log(`SFMS process ID: ${process.pid}`);
  console.log(`SQLite database: ${config.databasePath}`);
});
const sockets=new Set();
server.on('connection',socket=>{sockets.add(socket);socket.once('close',()=>sockets.delete(socket));});
let stopping=false;
function shutdown(signal,code=0) {
  if(stopping)return;
  stopping=true;
  console.log(`SFMS stopping (${signal}).`);
  // Drain active requests, then bound slow/incomplete connections to three seconds.
  const deadline=setTimeout(()=>{for(const socket of sockets)socket.destroy();},3000);
  server.close(()=>{
    clearTimeout(deadline);
    try{db.close();console.log('SFMS stopped. HTTP server and SQLite closed.');}
    catch(error){console.error(error.message);code=1;}
    if(process.env.SFMS_SHUTDOWN_TOKEN)process.stdin.pause();
    if(process.connected)process.disconnect();
    process.exitCode=code;
  });
  server.closeIdleConnections();
}
server.on('error',error=>{console.error(error.message);shutdown('server error',1);});
for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,()=>shutdown(signal));

// =====================================================
// SECTION: PRIVATE PARENT-CONTROLLED SHUTDOWN
// =====================================================
// The portable launcher owns this IPC channel; it is not an HTTP endpoint.
process.on('message',message=>{
  if(message?.type==='sfms:shutdown')shutdown('parent request');
});
// Startup tests pass a one-use token through inherited stdin. npm may sit between
// the test and this process, so Node IPC is not available for that specific test.
if(process.env.SFMS_SHUTDOWN_TOKEN){
  let pending='';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data',chunk=>{
    pending=(pending+chunk).slice(-4096);
    let newline;
    while((newline=pending.indexOf('\n'))!==-1){
      const line=pending.slice(0,newline).trim();pending=pending.slice(newline+1);
      if(line===process.env.SFMS_SHUTDOWN_TOKEN)shutdown('private stdin request');
    }
  });
  process.stdin.resume();
}
