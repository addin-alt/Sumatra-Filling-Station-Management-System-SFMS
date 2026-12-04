import test,{after,before} from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync,existsSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join,resolve } from 'node:path';
import { openDatabase,transaction } from '../src/database.js';
import { createApp } from '../src/app.js';
import { totalPoisha,amountPresetMl } from '../src/services/validation.js';
import { verifyProviderResult } from '../src/services/payments.js';

// =====================================================
// SECTION: ISOLATED SQLITE AND HTTP TEST FIXTURES
// =====================================================
let directory,db,server,base;
const cookies=new Map(),tokens=new Map();
before(async()=>{
  // Fixtures are independent of the developer's optional first-run password settings.
  process.env.DEMO_MANAGER_PASSWORD='Manager@12345';
  process.env.DEMO_ATTENDANT_PASSWORD='Attendant@12345';
  process.env.DEMO_CASHIER_PASSWORD='Cashier@12345';
  directory=mkdtempSync(join(tmpdir(),'sfms-test-'));
  db=openDatabase(join(directory,'nested','test.db'));
  server=createApp(db,{baseUrl:'http://127.0.0.1:5050'}).listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{await new Promise(resolve=>server.close(resolve));db.close();rmSync(directory,{recursive:true,force:true});});
async function request(path,{as,body,method=body?'POST':'GET',status=200,headers={},raw=false}={}) {
  const response=await fetch(`${base}/api${path}`,{method,headers:{'Content-Type':'application/json','X-SFMS-Request':'1',
    ...(as?{Cookie:cookies.get(as)||'','X-CSRF-Token':tokens.get(as)||''}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
  const data=raw?Buffer.from(await response.arrayBuffer()):await response.json();
  assert.equal(response.status,status,`${method} ${path}: ${raw?'binary':JSON.stringify(data)}`);
  return {data:raw?data:data.data,error:data.error,response};
}
async function signIn(username,password,alias=username) {
  const result=await request('/auth/login',{body:{username,password}});
  cookies.set(alias,result.response.headers.get('set-cookie').split(';')[0]);tokens.set(alias,result.data.csrfToken);return result.data;
}
let shift,cashSale,digitalSale,carriedSale,pending,initialStock;
const getSale=async(id)=>db.prepare('SELECT * FROM fuel_sale_details WHERE id=?').get(id);
async function fuel(nozzle=1,quantity=1000) {
  const {data:sale}=await request('/sales',{as:'attendant',body:{nozzle_id:nozzle,preset_kind:'LITRES',preset_value:quantity},status:201});
  await request(`/sales/${sale.id}/dispense`,{as:'attendant',body:{quantity_ml:quantity}});
  return (await request(`/sales/${sale.id}/finalize`,{as:'attendant',body:{}})).data;
}

// =====================================================
// SECTION: STARTUP, AUTHENTICATION AND PERMISSIONS TESTS
// =====================================================
test('01 Application health and automatic persistent database initialization',async()=>{
  assert.equal((await request('/health')).data.database,true);
  assert.ok(existsSync(join(directory,'nested','test.db')));
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
  assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,'delete');
  assert.equal(db.prepare('SELECT COUNT(*) count FROM schema_migrations').get().count,4);
  assert.equal(db.prepare('SELECT COUNT(*) count FROM fuel_sales').get().count,0);
  assert.equal(db.prepare('SELECT address FROM fuel_stations WHERE id=1').get().address,'Dhaka, Bangladesh');
});
test('Legacy seed suffix is hidden from public and manager views without changing stored station data',async()=>{
  const legacy='Dhaka, Bangladesh · University demonstration';
  db.prepare('UPDATE fuel_stations SET address=? WHERE id=1').run(legacy);
  try {
    assert.equal((await request('/public/station')).data.station.address,'Dhaka, Bangladesh');
    await signIn('manager','Manager@12345');
    assert.equal((await request('/stations',{as:'manager'})).data.station.address,'Dhaka, Bangladesh');
    assert.equal(db.prepare('SELECT address FROM fuel_stations WHERE id=1').get().address,legacy);
  } finally { db.prepare('UPDATE fuel_stations SET address=? WHERE id=1').run('Dhaka, Bangladesh'); }
});
test('02 Valid staff login, secure cookie and invalid credentials',async()=>{
  const manager=await signIn('manager','Manager@12345');assert.equal(manager.user.role,'MANAGER');assert.equal(manager.user.password_hash,undefined);
  await signIn('attendant','Attendant@12345');await signIn('cashier','Cashier@12345');
  await request('/auth/login',{body:{username:'manager',password:'wrong'},status:401});
  const result=await request('/auth/login',{body:{username:'cashier',password:'Cashier@12345'}});
  assert.match(result.response.headers.get('set-cookie'),/HttpOnly/i);assert.match(result.response.headers.get('set-cookie'),/SameSite=Strict/i);
});
test('03 Role permissions, unauthenticated access and CSRF are enforced',async()=>{
  await request('/staff',{status:401});await request('/staff',{as:'attendant',status:403});
  await request('/payments',{as:'attendant',status:403});
  await request('/shifts',{as:'cashier',body:{opening_cash_poisha:0},status:403});
  await request('/stations',{as:'manager',body:{name:'Bad',address:'Bad'},method:'PATCH',headers:{'X-CSRF-Token':'wrong'},status:403});
  await request('/auth/login',{body:{username:'manager',password:'Manager@12345'},headers:{'X-SFMS-Request':''},status:403});
  await request('/auth/login',{body:{username:'manager',password:'Manager@12345'},headers:{'Sec-Fetch-Site':'cross-site'},status:403});
});
test('04 Deactivated accounts, session revocation and staff password reset',async()=>{
  const {data:user}=await request('/staff',{as:'manager',body:{name:'Test Cashier',username:'testcash',role:'CASHIER',password:'TestCash@12345',active:1},status:201});
  await signIn('testcash','TestCash@12345');
  await request(`/staff/${user.id}`,{as:'manager',body:{name:user.name,username:user.username,role:user.role,active:0},method:'PATCH'});
  await request('/auth/me',{as:'testcash',status:401});await request('/auth/login',{body:{username:'testcash',password:'TestCash@12345'},status:401});
  await request(`/staff/${user.id}`,{as:'manager',body:{name:user.name,username:user.username,role:user.role,active:1,password:'ResetCash@12345'},method:'PATCH'});
  await signIn('testcash','ResetCash@12345');
});
test('05 Station infrastructure can be configured and invalid inputs rejected',async()=>{
  await request('/stations',{as:'manager',body:{name:'Sumatra Test Station',address:'Dhaka - test'},method:'PATCH'});
  const {data:fuel}=await request('/fuel-types',{as:'manager',body:{name:'Test grade',price_poisha:10000},status:201});
  const {data:tank}=await request('/tanks',{as:'manager',body:{number:'T-test',fuel_type_id:fuel.id,capacity_ml:50000},status:201});
  const {data:pump}=await request('/pumps',{as:'manager',body:{number:'P-test'},status:201});
  const {data:nozzle}=await request('/nozzles',{as:'manager',body:{number:'N-test',tank_id:tank.id,pump_id:pump.id,state:'AVAILABLE'},status:201});
  assert.equal(nozzle.tank_id,tank.id);
  await request(`/nozzles/${nozzle.id}`,{as:'manager',body:{number:'N-test',tank_id:tank.id,pump_id:pump.id,state:'DISABLED'},method:'PATCH'});
  await request('/fuel-types',{as:'manager',body:{name:'Fraction',price_poisha:1.5},status:400});
  await request('/fuel-types',{as:'attendant',body:{name:'Not allowed',price_poisha:10000},status:403});
});
test('06 Fuel delivery is atomic, affects only its tank and enforces capacity',async()=>{
  await request('/inventory',{as:'manager',body:{tank_id:1,type:'DELIVERY',quantity_ml:100000,reason:'DEL-001'},status:201});
  initialStock=100000;
  assert.equal(db.prepare('SELECT stock_ml FROM storage_tanks WHERE id=1').get().stock_ml,initialStock);
  assert.equal(db.prepare('SELECT stock_ml FROM storage_tanks WHERE id=2').get().stock_ml,0);
  await request('/inventory',{as:'manager',body:{tank_id:1,type:'DELIVERY',quantity_ml:20000000,reason:'Overflow'},status:400});
  assert.equal(db.prepare('SELECT stock_ml FROM storage_tanks WHERE id=1').get().stock_ml,initialStock);
});
test('07 Fueling and collection require an open shift',async()=>{
  await request('/sales',{as:'attendant',body:{nozzle_id:1,preset_kind:'LITRES',preset_value:10000},status:409});
  await request('/payments/cash',{as:'cashier',body:{sale_id:999,tendered_poisha:10000},status:409});
});
test('08 Manager opens exactly one work shift',async()=>{
  shift=(await request('/shifts',{as:'manager',body:{opening_cash_poisha:100000},status:201})).data;
  await request('/shifts',{as:'manager',body:{opening_cash_poisha:0},status:409});
});

// =====================================================
// SECTION: STOCK RESERVATION AND SALE FINALIZATION TESTS
// =====================================================
test('09 Attendant authorization reserves stock and locks the fuel price',async()=>{
  cashSale=(await request('/sales',{as:'attendant',body:{nozzle_id:1,preset_kind:'LITRES',preset_value:10000},status:201})).data;
  assert.equal(cashSale.price_poisha,12000);assert.equal(cashSale.reserved_ml,10000);
  assert.equal(db.prepare('SELECT stock_ml FROM storage_tanks WHERE id=1').get().stock_ml,100000);
});
test('10 Duplicate active nozzle, in-use reassignment and shift close are rejected',async()=>{
  await request('/sales',{as:'attendant',body:{nozzle_id:1,preset_kind:'LITRES',preset_value:1000},status:409});
  await request('/nozzles/1',{as:'manager',body:{number:'N-01',pump_id:1,tank_id:2,state:'AVAILABLE'},method:'PATCH',status:409});
  await request(`/shifts/${shift.id}/close`,{as:'manager',body:{closing_cash_poisha:0},status:409});
});
test('11 Shared-tank reservations prevent overselling and unsafe stock corrections',async()=>{
  await request('/sales',{as:'attendant',body:{nozzle_id:4,preset_kind:'LITRES',preset_value:95000},status:409});
  await request('/inventory',{as:'manager',body:{tank_id:1,type:'ADJUSTMENT',quantity_ml:-95000,reason:'Unsafe correction'},status:409});
});
test('12 Price changes do not alter an authorized sale',async()=>{
  await request('/fuel-types/1',{as:'manager',body:{name:'Petrol',price_poisha:13000},method:'PATCH'});
  assert.equal((await getSale(cashSale.id)).price_poisha,12000);
});
test('13 Cumulative dispensing is bounded, monotonic and cannot be cancelled after delivery',async()=>{
  await request(`/sales/${cashSale.id}/dispense`,{as:'attendant',body:{quantity_ml:10001},status:400});
  await request(`/sales/${cashSale.id}/dispense`,{as:'attendant',body:{quantity_ml:5000,total_poisha:1}});
  await request(`/sales/${cashSale.id}/dispense`,{as:'attendant',body:{quantity_ml:4000},status:400});
  await request(`/sales/${cashSale.id}/cancel`,{as:'attendant',body:{},status:409});
  await request(`/sales/${cashSale.id}/dispense`,{as:'attendant',body:{quantity_ml:10000}});
});
test('14 Finalization atomically deducts stock once and updates the meter',async()=>{
  cashSale=(await request(`/sales/${cashSale.id}/finalize`,{as:'attendant',body:{quantity_ml:99999,total_poisha:1}})).data;
  assert.equal(cashSale.quantity_ml,10000);assert.equal(cashSale.total_poisha,120000);assert.equal(cashSale.payment_status,'UNPAID');
  assert.match(cashSale.slip_number,/^SF-[A-F0-9]{24}$/);
  assert.equal(db.prepare('SELECT stock_ml FROM storage_tanks WHERE id=1').get().stock_ml,90000);
  assert.equal(db.prepare('SELECT meter_ml FROM nozzles WHERE id=1').get().meter_ml,10000);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM inventory_transactions WHERE sale_id=?').get(cashSale.id).n,1);
});
test('15 Concurrent repeated finalization returns one original sale',async()=>{
  const responses=await Promise.all([request(`/sales/${cashSale.id}/finalize`,{as:'attendant',body:{}}),request(`/sales/${cashSale.id}/finalize`,{as:'attendant',body:{}})]);
  assert.equal(responses[0].data.slip_number,cashSale.slip_number);assert.equal(responses[1].data.slip_number,cashSale.slip_number);
  assert.equal(db.prepare('SELECT stock_ml FROM storage_tanks WHERE id=1').get().stock_ml,90000);
});
test('16 Unpaid slip PDF and QR exist; paid receipt is gated',async()=>{
  const pdf=await request(`/public/sales/${cashSale.slip_number}/slip.pdf`,{raw:true});assert.equal(pdf.data.subarray(0,4).toString(),'%PDF');
  const qr=await request(`/public/sales/${cashSale.slip_number}/qr`,{raw:true});assert.equal(qr.data.subarray(1,4).toString(),'PNG');
  await request(`/public/sales/${cashSale.slip_number}/receipt.pdf`,{status:409});
  if(process.env.PDF_QA_OUTPUT)writeFileSync(resolve(process.env.PDF_QA_OUTPUT,'unpaid-slip.pdf'),pdf.data);
});
test('17 Public lookup reveals only transaction fields, never staff or internal IDs',async()=>{
  const {data}=await request(`/public/sales/${cashSale.slip_number}`);
  assert.equal(data.slip_number,cashSale.slip_number);assert.equal(data.total_poisha,120000);
  for(const key of ['id','attendant_id','shift_id','tank_id','password_hash','username','cashier_id'])assert.equal(data[key],undefined);
  await request('/public/sales/1',{status:404});
  const found=(await request(`/sales/lookup/${cashSale.slip_number}`,{as:'cashier'})).data;assert.equal(found.id,cashSale.id);
});

// =====================================================
// SECTION: CASH AND VERIFIED SANDBOX PAYMENT TESTS
// =====================================================
test('18 Insufficient cash rejected; tendered amount, change and settlement are exact',async()=>{
  await request('/payments/cash',{as:'cashier',body:{sale_id:cashSale.id,tendered_poisha:119999},status:400});
  const {data:payment}=await request('/payments/cash',{as:'cashier',body:{sale_id:cashSale.id,tendered_poisha:150000},status:201});
  assert.equal(payment.change_poisha,30000);assert.equal(payment.confirmed_poisha,120000);
  assert.equal((await getSale(cashSale.id)).payment_status,'PAID');
  assert.equal(db.prepare('SELECT stock_ml FROM storage_tanks WHERE id=1').get().stock_ml,90000);
});
test('19 A second successful cash or digital settlement is rejected',async()=>{
  await request('/payments/cash',{as:'cashier',body:{sale_id:cashSale.id,tendered_poisha:150000},status:409});
  await request('/payments/digital',{as:'cashier',body:{sale_id:cashSale.id},status:409});
});
test('20 Receipt reprinting preserves references, payment count and inventory',async()=>{
  const before=await getSale(cashSale.id), count=db.prepare('SELECT COUNT(*) n FROM payments').get().n;
  const pdf=await request(`/public/sales/${cashSale.slip_number}/receipt.pdf`,{raw:true});assert.equal(pdf.data.subarray(0,4).toString(),'%PDF');
  await request(`/public/sales/${cashSale.slip_number}/receipt.pdf`,{raw:true});
  assert.equal((await getSale(cashSale.id)).receipt_number,before.receipt_number);assert.equal(db.prepare('SELECT COUNT(*) n FROM payments').get().n,count);
  assert.equal(db.prepare('SELECT stock_ml FROM storage_tanks WHERE id=1').get().stock_ml,90000);
  if(process.env.PDF_QA_OUTPUT)writeFileSync(resolve(process.env.PDF_QA_OUTPUT,'paid-receipt.pdf'),pdf.data);
});
test('21 Digital initiation is pending and blocks conflicting collection and shift close',async()=>{
  digitalSale=await fuel(4,2000);
  pending=(await request('/payments/digital',{as:'cashier',body:{sale_id:digitalSale.id},status:201})).data;
  assert.equal(pending.status,'PENDING');assert.equal((await getSale(digitalSale.id)).payment_status,'UNPAID');
  await request('/payments/cash',{as:'cashier',body:{sale_id:digitalSale.id,tendered_poisha:30000},status:409});
  await request('/payments/digital',{as:'cashier',body:{sale_id:digitalSale.id},status:409});
  await request(`/shifts/${shift.id}/close`,{as:'manager',body:{closing_cash_poisha:220000},status:409});
});
test('22 Wrong provider reference or amount cannot verify settlement',()=>{
  assert.throws(()=>transaction(db,()=>verifyProviderResult(db,pending,{reference:'wrong',amount:pending.attempted_poisha,status:'SUCCESS'})),/verification failed/);
  assert.throws(()=>transaction(db,()=>verifyProviderResult(db,pending,{reference:pending.provider_reference,amount:1,status:'SUCCESS'})),/verification failed/);
});
test('23 Failed digital response preserves an unpaid sale and attempt history',async()=>{
  await request(`/payments/${pending.id}/resolve`,{as:'cashier',body:{outcome:'FAILED'}});
  assert.equal((await getSale(digitalSale.id)).payment_status,'UNPAID');assert.equal(db.prepare('SELECT status FROM payments WHERE id=?').get(pending.id).status,'FAILED');
});
test('24 Retry succeeds; duplicate confirmation is idempotent with stable receipt',async()=>{
  pending=(await request('/payments/digital',{as:'cashier',body:{sale_id:digitalSale.id},status:201})).data;
  await request(`/payments/${pending.id}/resolve`,{as:'cashier',body:{outcome:'SUCCESS'}});
  const receipt=(await getSale(digitalSale.id)).receipt_number;
  await request(`/payments/${pending.id}/resolve`,{as:'cashier',body:{outcome:'SUCCESS'}});
  assert.equal((await getSale(digitalSale.id)).receipt_number,receipt);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM payments WHERE sale_id=? AND status='SUCCESS'").get(digitalSale.id).n,1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM payments WHERE sale_id=?').get(digitalSale.id).n,2);
  await request(`/payments/${pending.id}/resolve`,{as:'cashier',body:{outcome:'FAILED'},status:409});
});
test('25 Competing cash payments yield exactly one successful settlement',async()=>{
  const sale=await fuel(1,1000);
  const requests=await Promise.all([1,2].map(()=>fetch(`${base}/api/payments/cash`,{method:'POST',headers:{'Content-Type':'application/json','X-SFMS-Request':'1','X-CSRF-Token':tokens.get('cashier'),Cookie:cookies.get('cashier')},body:JSON.stringify({sale_id:sale.id,tendered_poisha:13000})})));
  assert.deepEqual(requests.map(r=>r.status).sort(),[201,409]);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM payments WHERE sale_id=? AND status='SUCCESS'").get(sale.id).n,1);
});
test('26 Authorized stock corrections retain reasons and reject missing or unsafe data',async()=>{
  const stock=db.prepare('SELECT stock_ml FROM storage_tanks WHERE id=1').get().stock_ml;
  const {data:adjustment}=await request('/inventory',{as:'manager',body:{tank_id:1,type:'ADJUSTMENT',quantity_ml:-1000,reason:'Measured demonstration correction'},status:201});
  assert.equal(adjustment.staff_id,1);assert.match(adjustment.reason,/Measured/);
  assert.equal(db.prepare('SELECT stock_ml FROM storage_tanks WHERE id=1').get().stock_ml,stock-1000);
  await request('/inventory',{as:'manager',body:{tank_id:1,type:'ADJUSTMENT',quantity_ml:1,reason:''},status:400});
  await request('/inventory',{as:'cashier',body:{tank_id:1,type:'ADJUSTMENT',quantity_ml:1,reason:'No access'},status:403});
});
test('27 Amount preset floors volume; exact money rounding is deterministic',async()=>{
  assert.equal(totalPoisha(1,500),1);assert.equal(totalPoisha(1,499),0);assert.equal(totalPoisha(10001,12345),123462);
  assert.equal(amountPresetMl(100000,13000),7692);
  const {data:sale}=await request('/sales',{as:'attendant',body:{nozzle_id:1,preset_kind:'AMOUNT',preset_value:100000},status:201});
  assert.equal(sale.reserved_ml,7692);assert.ok(totalPoisha(sale.reserved_ml,sale.price_poisha)<=100000);
  await request(`/sales/${sale.id}/cancel`,{as:'attendant',body:{}});
});
test('28 Shift closing reconciliation excludes digital and records counted difference',async()=>{
  carriedSale=await fuel(1,500);
  const {data:closed}=await request(`/shifts/${shift.id}/close`,{as:'manager',body:{closing_cash_poisha:230000}});
  assert.equal(closed.cash_poisha,133000);assert.equal(closed.digital_poisha,26000);assert.equal(closed.expected_cash_poisha,233000);assert.equal(closed.difference_poisha,-3000);
  await request('/payments/cash',{as:'cashier',body:{sale_id:carriedSale.id,tendered_poisha:6500},status:409});
});
test('29 A later collection shift does not change the original sale shift',async()=>{
  const {data:second}=await request('/shifts',{as:'manager',body:{opening_cash_poisha:0},status:201});
  const {data:payment}=await request('/payments/cash',{as:'cashier',body:{sale_id:carriedSale.id,tendered_poisha:6500},status:201});
  assert.equal(payment.shift_id,second.id);assert.equal((await getSale(carriedSale.id)).shift_id,shift.id);
  await request(`/sales/${cashSale.id}/finalize`,{as:'attendant',body:{}});
});
test('30 Reports reconcile source records and CSV export is real',async()=>{
  const {data}=await request('/reports',{as:'manager'});
  assert.equal(data.summary.sale_count,4);assert.equal(data.summary.cash_poisha,139500);assert.equal(data.summary.digital_poisha,26000);
  assert.ok(data.stock_checks.every(t=>t.variance_ml===0));assert.ok(data.meter_checks.every(n=>n.variance_ml===0));
  const csv=await request('/reports/export?kind=sales',{as:'manager',raw:true});assert.match(csv.data.toString(),new RegExp(cashSale.slip_number));
  await request('/reports?from=2026-02-30',{as:'manager',status:400});
});
test('31 Owner edits are transactional while stock and unique constraints remain enforced',()=>{
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE fuel_sales SET quantity_ml=1 WHERE id=?').run(cashSale.id);
    assert.equal(db.prepare('SELECT total_poisha FROM fuel_sales WHERE id=?').get(cashSale.id).total_poisha,12);
    db.prepare('DELETE FROM fuel_sales WHERE id=?').run(cashSale.id);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM payments WHERE sale_id=?').get(cashSale.id).n,0);
  }finally{db.exec('ROLLBACK');}
  assert.throws(()=>db.exec('UPDATE storage_tanks SET stock_ml=-1 WHERE id=1'),/CHECK|must match/);
  assert.throws(()=>db.prepare("INSERT INTO payments(sale_id,cashier_id,shift_id,method,status,attempted_poisha,provider_reference,attempted_at,confirmed_at) VALUES (?,3,1,'DIGITAL','SUCCESS',120000,'duplicate','now','now')").run(cashSale.id),/UNIQUE/);
});
test('32 Restart preserves records, passwords, migrations, sessions and active fueling',async()=>{
  const {data:active}=await request('/sales',{as:'attendant',body:{nozzle_id:1,preset_kind:'LITRES',preset_value:1000},status:201});
  await request(`/sales/${active.id}/dispense`,{as:'attendant',body:{quantity_ml:500}});
  const before=db.prepare('SELECT password_hash FROM staff_users WHERE id=1').get().password_hash;
  const records=db.prepare('SELECT COUNT(*) n FROM fuel_sales').get().n;
  await new Promise(resolve=>server.close(resolve));db.close();db=openDatabase(join(directory,'nested','test.db'));
  server=createApp(db).listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));base=`http://127.0.0.1:${server.address().port}`;
  assert.equal(db.prepare('SELECT COUNT(*) n FROM fuel_sales').get().n,records);assert.equal(db.prepare('SELECT password_hash FROM staff_users WHERE id=1').get().password_hash,before);
  assert.equal((await getSale(active.id)).quantity_ml,500);assert.equal(db.prepare('SELECT state FROM nozzles WHERE id=1').get().state,'IN_USE');
  await request('/auth/me',{as:'manager'});await request(`/sales/${active.id}/finalize`,{as:'attendant',body:{}});
});
test('33 Consistent SQLite backup can be reopened without losing business records',()=>{
  const destination=join(directory,'backup.db');db.prepare('VACUUM INTO ?').run(destination);
  const copy=openDatabase(destination);
  assert.equal(copy.prepare('SELECT COUNT(*) n FROM fuel_sales').get().n,db.prepare('SELECT COUNT(*) n FROM fuel_sales').get().n);
  assert.equal(copy.prepare('PRAGMA integrity_check').get().integrity_check,'ok');copy.close();
});
test('34 Logout and session expiration block protected operations',async()=>{
  await request('/auth/logout',{as:'testcash',body:{}});await request('/auth/me',{as:'testcash',status:401});
  await signIn('testcash','ResetCash@12345');db.prepare('UPDATE auth_sessions SET expires_at=? WHERE staff_id=(SELECT id FROM staff_users WHERE username=?)').run('2000-01-01T00:00:00.000Z','testcash');
  await request('/auth/me',{as:'testcash',status:401});
});
test('35 Login rate limiting rejects repeated failures',async()=>{
  for(let i=0;i<25;i++){const response=await fetch(`${base}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json','X-SFMS-Request':'1'},body:JSON.stringify({username:'nobody',password:'incorrect'})});if(response.status===429)return;}
  assert.fail('Expected rate limit response.');
});
