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
    process.exitCode=code;
  });
  server.closeIdleConnections();
}
server.on('error',error=>{console.error(error.message);shutdown('server error',1);});
for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,()=>shutdown(signal));
