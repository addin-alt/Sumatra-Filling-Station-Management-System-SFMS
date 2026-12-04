import { transaction } from '../database.js';
import { fail, found, integer, choice, now } from './validation.js';
import { permit } from './auth.js';
import { activeShift } from './station.js';
import { reference } from './sales.js';

function collectible(db,saleId) {
  const sale=found(db.prepare('SELECT * FROM fuel_sale_details WHERE id=?').get(saleId));
  if (sale.fueling_status !== 'FINALIZED') fail('Only finalized sales can be collected.');
  if (sale.payment_status === 'PAID') fail('This sale has already been paid.',409);
  if (db.prepare("SELECT id FROM payments WHERE sale_id=? AND status='PENDING'").get(saleId)) fail('Resolve the pending sandbox payment before another collection.',409);
  return sale;
}

// =====================================================
// SECTION: CASH PAYMENT AND CHANGE CALCULATION
// =====================================================
export function collectCash(db,user,body) {
  permit(user,'CASHIER'); const saleId=integer(body.sale_id,'Sale ID',1), tendered=integer(body.tendered_poisha,'Cash tendered',1);
  return transaction(db, () => {
    const shift=activeShift(db),sale=collectible(db,saleId);
    if (tendered < sale.total_poisha) fail('Cash tendered is less than the amount due.');
    const time=now();
    const id=db.prepare(`INSERT INTO payments(sale_id,cashier_id,shift_id,method,status,attempted_poisha,
      tendered_poisha,attempted_at,confirmed_at) VALUES (?,?,?,'CASH','SUCCESS',?,?,?,?)`)
      .run(saleId,user.id,shift.id,sale.total_poisha,tendered,time,time).lastInsertRowid;
    // SQLite creates the receipt only after a successful payment exists.
    return db.prepare('SELECT * FROM payments WHERE id=?').get(id);
  });
}

// =====================================================
// SECTION: DIGITAL PAYMENT INITIATION
// =====================================================
export function startDigital(db,user,body) {
  permit(user,'CASHIER'); const saleId=integer(body.sale_id,'Sale ID',1);
  return transaction(db, () => {
    const shift=activeShift(db),sale=collectible(db,saleId);
    const id=db.prepare(`INSERT INTO payments(sale_id,cashier_id,shift_id,method,status,attempted_poisha,provider_reference,attempted_at)
      VALUES (?,?,?,'DIGITAL','PENDING',?,?,?)`).run(saleId,user.id,shift.id,sale.total_poisha,reference('SANDBOX'),now()).lastInsertRowid;
    return db.prepare('SELECT * FROM payments WHERE id=?').get(id);
  });
}

// =====================================================
// SECTION: LOCAL SANDBOX PROVIDER AND DIGITAL PAYMENT VERIFICATION
// =====================================================
function localProvider(attempt,outcome) {
  // A local demonstration provider; never asks for card data or calls a financial network.
  return { reference:attempt.provider_reference, amount:attempt.attempted_poisha, status:outcome };
}
export function verifyProviderResult(db,attempt,result) {
  const sale=found(db.prepare('SELECT * FROM fuel_sale_details WHERE id=?').get(attempt.sale_id));
  if (result.reference !== attempt.provider_reference || result.amount !== attempt.attempted_poisha || result.amount !== sale.total_poisha) fail('Sandbox reference or amount verification failed.',409);
  if (!['SUCCESS','FAILED'].includes(result.status)) fail('Provider result has not settled.');
  if (attempt.status !== 'PENDING') {
    if (attempt.status !== result.status) fail('This attempt already has a different final result.',409);
    return attempt; // Callback replay does not create another payment or receipt.
  }
  if (sale.payment_status !== 'UNPAID') fail('This sale has already been settled.',409);
  if (result.status === 'SUCCESS') {
    db.prepare("UPDATE payments SET status='SUCCESS',confirmed_at=? WHERE id=?").run(now(),attempt.id);
  } else db.prepare("UPDATE payments SET status='FAILED',confirmed_at=? WHERE id=?").run(now(),attempt.id);
  return db.prepare('SELECT * FROM payments WHERE id=?').get(attempt.id);
}
export function resolveDigital(db,user,id,body) {
  permit(user,'CASHIER'); const outcome=choice(body.outcome,['SUCCESS','FAILED'],'sandbox outcome');
  return transaction(db, () => {
    const attempt=found(db.prepare('SELECT * FROM payments WHERE id=?').get(id));
    if (attempt.method !== 'DIGITAL') fail('Only sandbox attempts can be resolved here.');
    if (attempt.cashier_id !== user.id) fail('Only the cashier who started this attempt can resolve it.',403);
    if (attempt.status === 'PENDING' && activeShift(db).id !== attempt.shift_id) fail('The collection shift must remain open.',409);
    return verifyProviderResult(db,attempt,localProvider(attempt,outcome));
  });
}
export function listPayments(db,user) {
  permit(user,'MANAGER','CASHIER');
  const base='SELECT p.*,s.slip_number FROM payments p JOIN fuel_sales s ON s.id=p.sale_id';
  return user.role === 'CASHIER' ? db.prepare(`${base} WHERE p.cashier_id=? ORDER BY p.id DESC`).all(user.id) : db.prepare(`${base} ORDER BY p.id DESC`).all();
}
