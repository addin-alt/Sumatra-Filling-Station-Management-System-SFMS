import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import * as auth from '../services/auth.js';
import * as station from '../services/station.js';
import * as sales from '../services/sales.js';
import * as payments from '../services/payments.js';
import { report,reportCsv } from '../services/reports.js';
import { transactionPdf,qrImage } from '../services/documents.js';
import { displayStation } from '../services/branding.js';
import { fail,identifier } from '../services/validation.js';

export function apiRouter(db,config) {
  const router=Router();
  const ok=(res,data,status=200)=>res.status(status).json({data});
  const cookieOptions={httpOnly:true,sameSite:'strict',secure:config.secureCookie,path:'/',maxAge:8*3600000};
  const token=req=>req.headers.cookie?.split(';').map(v=>v.trim()).find(v=>v.startsWith('sfms_session='))?.slice(13);
  const roles=(...roles)=>(req,res,next)=>{auth.permit(req.user,...roles);next();};
  const id=req=>identifier(req.params.id);

  // =====================================================
  // SECTION: HEALTH, STAFF LOGIN AND PUBLIC TRANSACTION LOOKUP
  // =====================================================
  router.get('/health',(req,res)=>ok(res,{status:'ok',database:db.prepare('SELECT 1 AS ready').get().ready===1}));
  router.use((req,res,next)=>{
    if (!['GET','HEAD','OPTIONS'].includes(req.method)) {
      // Browsers cannot send this custom header cross-origin without an approved preflight.
      if (req.get('X-SFMS-Request') !== '1' || !req.is('application/json')) fail('Invalid request origin or content type.',403);
      if (req.get('Sec-Fetch-Site') === 'cross-site') fail('Cross-site requests are not allowed.',403);
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) fail('Send a JSON object as the request body.');
    }
    next();
  });
  router.post('/auth/login',rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:'draft-8',legacyHeaders:false,
    message:{error:{message:'Too many login attempts. Try again in 15 minutes.'}}}),(req,res)=>{
    const result=auth.login(db,req.body);res.cookie('sfms_session',result.token,cookieOptions);ok(res,{user:result.user,csrfToken:result.csrfToken});
  });
  router.use('/public',rateLimit({windowMs:60*1000,limit:120,legacyHeaders:false,standardHeaders:'draft-8',message:{error:{message:'Too many lookups. Please try again shortly.'}}}));
  router.get('/public/station',(req,res)=>ok(res,{station:displayStation(db.prepare('SELECT name,address FROM fuel_stations').get()),fuels:db.prepare('SELECT name,price_poisha FROM fuel_types').all()}));
  router.get('/public/sales/:reference',(req,res)=>ok(res,sales.publicSale(db,sales.lookupSale(db,req.params.reference))));
  router.get('/public/sales/:reference/qr',async(req,res)=>{const sale=sales.lookupSale(db,req.params.reference);res.type('png').send(await qrImage(config.baseUrl,sale.slip_number));});
  router.get('/public/sales/:reference/:kind.pdf',async(req,res)=>{
    const sale=sales.publicSale(db,sales.lookupSale(db,req.params.reference));
    const pdf=await transactionPdf(sale,req.params.kind,config.baseUrl);
    res.type('pdf').set('Content-Disposition',`inline; filename="${req.params.kind}-${sale.slip_number}.pdf"`).send(pdf);
  });

  // =====================================================
  // SECTION: AUTHENTICATION, CSRF AND ROLE BASED PERMISSIONS
  // =====================================================
  router.use((req,res,next)=>{
    req.user=auth.authenticate(db,token(req));
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.get('X-CSRF-Token') !== req.user.csrf_token) fail('Security token expired. Reload and sign in again.',403);
    next();
  });
  router.get('/auth/me',(req,res)=>ok(res,{user:auth.safeStaff(req.user),csrfToken:req.user.csrf_token}));
  router.post('/auth/logout',(req,res)=>{auth.logout(db,token(req));res.clearCookie('sfms_session',{...cookieOptions,maxAge:undefined});ok(res,{message:'Signed out.'});});
  router.patch('/auth/profile',(req,res)=>{const result=auth.updateProfile(db,req.user,req.body);res.clearCookie('sfms_session',{...cookieOptions,maxAge:undefined});ok(res,result);});
  router.get('/staff',roles('MANAGER'),(req,res)=>ok(res,db.prepare('SELECT id,name,username,role,active FROM staff_users').all()));
  router.post('/staff',(req,res)=>ok(res,auth.saveStaff(db,req.user,req.body),201));
  router.patch('/staff/:id',(req,res)=>ok(res,auth.saveStaff(db,req.user,req.body,id(req))));

  // =====================================================
  // SECTION: STATION INFRASTRUCTURE AND WORK SHIFT ROUTES
  // =====================================================
  router.get('/stations',(req,res)=>ok(res,station.setupData(db)));
  router.patch('/stations',(req,res)=>ok(res,station.saveStation(db,req.user,req.body)));
  for (const [path,key,save] of [['fuel-types','fuels',station.saveFuel],['tanks','tanks',station.saveTank],['pumps','pumps',station.savePump],['nozzles','nozzles',station.saveNozzle]]) {
    router.get(`/${path}`,(req,res)=>ok(res,station.setupData(db)[key]));
    router.post(`/${path}`,(req,res)=>ok(res,save(db,req.user,req.body),201));
    router.patch(`/${path}/:id`,(req,res)=>ok(res,save(db,req.user,req.body,id(req))));
  }
  router.get('/shifts',roles('MANAGER'),(req,res)=>ok(res,station.shifts(db)));
  router.post('/shifts',(req,res)=>ok(res,station.openShift(db,req.user,req.body),201));
  router.post('/shifts/:id/close',(req,res)=>ok(res,station.closeShift(db,req.user,id(req),req.body)));
  router.get('/inventory',roles('MANAGER'),(req,res)=>ok(res,db.prepare(`SELECT i.*,t.number tank_number,u.name staff_name FROM inventory_transactions i
    JOIN storage_tanks t ON t.id=i.tank_id JOIN staff_users u ON u.id=i.staff_id ORDER BY i.id DESC`).all()));
  router.post('/inventory',(req,res)=>ok(res,station.changeStock(db,req.user,req.body),201));

  // =====================================================
  // SECTION: FUEL SALES AND PAYMENT ROUTES
  // =====================================================
  router.get('/sales',(req,res)=>ok(res,sales.listSales(db,req.user)));
  router.get('/sales/lookup/:reference',roles('MANAGER','CASHIER'),(req,res)=>{
    const sale=sales.lookupSale(db,req.params.reference);
    ok(res,{...sale,attempts:db.prepare('SELECT id,status,method,cashier_id,provider_reference FROM payments WHERE sale_id=? ORDER BY id DESC').all(sale.id)});
  });
  router.post('/sales',(req,res)=>ok(res,sales.authorizeSale(db,req.user,req.body),201));
  router.post('/sales/:id/dispense',(req,res)=>ok(res,sales.dispense(db,req.user,id(req),req.body)));
  router.post('/sales/:id/finalize',(req,res)=>ok(res,sales.finalizeSale(db,req.user,id(req))));
  router.post('/sales/:id/cancel',(req,res)=>ok(res,sales.cancelSale(db,req.user,id(req))));
  router.get('/payments',(req,res)=>ok(res,payments.listPayments(db,req.user)));
  router.post('/payments/cash',(req,res)=>ok(res,payments.collectCash(db,req.user,req.body),201));
  router.post('/payments/digital',(req,res)=>ok(res,payments.startDigital(db,req.user,req.body),201));
  router.post('/payments/:id/resolve',(req,res)=>ok(res,payments.resolveDigital(db,req.user,id(req),req.body)));

  // =====================================================
  // SECTION: REPORTS AND RECONCILIATION ROUTES
  // =====================================================
  router.get('/reports',roles('MANAGER'),(req,res)=>ok(res,report(db,req.query)));
  router.get('/reports/export',roles('MANAGER'),(req,res)=>res.type('csv').attachment(`sfms-${['sales','collections','inventory','shifts'].includes(req.query.kind)?req.query.kind:'report'}.csv`).send(reportCsv(report(db,req.query),req.query.kind)));
  router.use((req,res)=>fail('API endpoint not found.',404));
  return router;
}
