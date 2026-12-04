import express from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { apiRouter } from './routes/api.js';
import { config as defaults } from './config.js';

// =====================================================
// SECTION: EXPRESS APPLICATION AND PRODUCTION FRONTEND
// =====================================================
export function createApp(db,overrides={}) {
  const config={...defaults,...overrides},app=express();
  app.disable('x-powered-by');
  app.use(helmet({contentSecurityPolicy:{directives:{'script-src':["'self'"],'style-src':["'self'","'unsafe-inline'"],
    'img-src':["'self'",'data:'],'upgrade-insecure-requests':config.secureCookie?[]:null}},strictTransportSecurity:config.secureCookie}));
  app.use(express.json({limit:'32kb'}));
  app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');next();},apiRouter(db,config));
  app.use(express.static(config.frontendDirectory));
  app.get('/{*path}',(req,res)=>{
    const index=resolve(config.frontendDirectory,'index.html');
    if (existsSync(index)) res.sendFile(index);
    else res.status(503).send('Frontend has not been built. Run npm run build or use the Vite development address.');
  });

  // =====================================================
  // SECTION: SAFE ERROR HANDLING
  // =====================================================
  app.use((error,req,res,next)=>{
    if (res.headersSent) return next(error);
    const constraint=error.code?.startsWith('ERR_SQLITE') && /constraint|UNIQUE|FOREIGN KEY/i.test(error.message);
    const status=error.status || (constraint?409:500);
    if (status===500) console.error('SFMS request failed:',error.message);
    res.status(status).json({error:{message:constraint?'This change conflicts with an existing record or business rule.':status===500?'An unexpected error occurred. Please retry or contact the manager.':error.message}});
  });
  return app;
}
