import { randomBytes } from 'node:crypto';
import { transaction } from '../database.js';
import { fail, found, integer, choice, totalPoisha, amountPresetMl, now } from './validation.js';
import { permit } from './auth.js';
import { activeShift, reservedStock } from './station.js';
import { displayStation } from './branding.js';

export const reference = prefix => `${prefix}-${randomBytes(12).toString('hex').toUpperCase()}`;
export function ownSale(db,user,id) {
  const sale=found(db.prepare('SELECT * FROM fuel_sale_details WHERE id=?').get(id));
  if (user.role === 'ATTENDANT' && sale.attendant_id !== user.id) fail('This sale belongs to another attendant.',403);
  return sale;
}
export function listSales(db,user) {
  return user.role === 'ATTENDANT'
    ? db.prepare('SELECT * FROM fuel_sale_details WHERE attendant_id=? ORDER BY id DESC').all(user.id)
    : db.prepare('SELECT * FROM fuel_sale_details ORDER BY id DESC').all();
}

// =====================================================
// SECTION: START FUEL DISPENSING AND RESERVE TANK STOCK
// =====================================================
export function authorizeSale(db,user,body) {
  permit(user,'ATTENDANT');
  const nozzleId=integer(body.nozzle_id,'Nozzle ID',1);
  const kind=choice(body.preset_kind,['LITRES','AMOUNT'],'preset');
  const value=integer(body.preset_value,'Preset',1);
  return transaction(db, () => {
    const shift=activeShift(db);
    const nozzle=found(db.prepare(`SELECT n.*, p.number pump_number, t.fuel_type_id, t.stock_ml, f.name fuel_name, f.price_poisha
      FROM nozzles n JOIN pumps p ON p.id=n.pump_id JOIN storage_tanks t ON t.id=n.tank_id JOIN fuel_types f ON f.id=t.fuel_type_id WHERE n.id=?`).get(nozzleId));
    if (nozzle.state !== 'AVAILABLE') fail('This nozzle is not available.',409);
    const reserved=kind === 'LITRES' ? value : amountPresetMl(value,nozzle.price_poisha);
    if (reserved < 1 || totalPoisha(reserved,nozzle.price_poisha) < 1) fail('Preset is too small.');
    if (reserved > nozzle.stock_ml-reservedStock(db,nozzle.tank_id)) fail('Not enough unreserved fuel in this tank.',409);
    const id=db.prepare(`INSERT INTO fuel_sales(nozzle_id,tank_id,fuel_type_id,shift_id,attendant_id,fuel_name,pump_number,nozzle_number,
      price_poisha,preset_kind,preset_value,reserved_ml,authorized_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(nozzleId,nozzle.tank_id,nozzle.fuel_type_id,
      shift.id,user.id,nozzle.fuel_name,nozzle.pump_number,nozzle.number,nozzle.price_poisha,kind,value,reserved,now()).lastInsertRowid;
    // SQLite synchronizes nozzle availability for API and owner SQL writes.
    return ownSale(db,user,id);
  });
}

// =====================================================
// SECTION: PERSIST FUEL DISPENSING PROGRESS
// =====================================================
export function dispense(db,user,id,body) {
  permit(user,'ATTENDANT'); const quantity=integer(body.quantity_ml,'Cumulative quantity',0);
  return transaction(db, () => {
    const sale=ownSale(db,user,id);
    if (!['AUTHORIZED','DISPENSING'].includes(sale.fueling_status)) fail('This fueling operation is already finished.',409);
    if (activeShift(db).id !== sale.shift_id) fail('The fueling shift is no longer active.',409);
    if (quantity < sale.quantity_ml || quantity > sale.reserved_ml) fail('Meter quantity must increase and remain within the reserved preset.');
    db.prepare("UPDATE fuel_sales SET quantity_ml=?,fueling_status='DISPENSING' WHERE id=?").run(quantity,id);
    return ownSale(db,user,id);
  });
}
export function cancelSale(db,user,id) {
  permit(user,'ATTENDANT');
  return transaction(db, () => {
    const sale=ownSale(db,user,id);
    if (sale.fueling_status === 'CANCELLED') return sale;
    if (sale.quantity_ml || sale.fueling_status === 'FINALIZED') fail('Dispensed fuel must be finalized; it cannot be cancelled.',409);
    db.prepare("UPDATE fuel_sales SET fueling_status='CANCELLED' WHERE id=?").run(id);
    return ownSale(db,user,id);
  });
}

// =====================================================
// SECTION: FINALIZE SALE AND REDUCE TANK STOCK
// =====================================================
export function finalizeSale(db,user,id) {
  permit(user,'ATTENDANT');
  return transaction(db, () => {
    const sale=ownSale(db,user,id);
    if (sale.fueling_status === 'FINALIZED') return sale; // Safe retry, even after the shift closes.
    if (!['AUTHORIZED','DISPENSING'].includes(sale.fueling_status) || sale.quantity_ml <= 0) fail('Dispense some fuel before finalizing.');
    if (activeShift(db).id !== sale.shift_id) fail('The original shift must remain open.',409);
    const tank=found(db.prepare('SELECT * FROM storage_tanks WHERE id=?').get(sale.tank_id));
    if (tank.stock_ml < reservedStock(db,sale.tank_id)) fail('Stock does not cover active reservations.',409);
    const total=totalPoisha(sale.quantity_ml,sale.price_poisha);
    if (total < 1) fail('Dispense enough fuel to produce at least one poisha.');
    const slip=reference('SF'), time=now();
    db.prepare("UPDATE fuel_sales SET fueling_status='FINALIZED',finalized_at=?,slip_number=? WHERE id=?").run(time,slip,id);
    // The sale trigger creates one deduction and synchronizes stock and meter.
    return ownSale(db,user,id);
  });
}

// =====================================================
// SECTION: SALE LOOKUP AND PUBLIC PRIVACY
// =====================================================
export function lookupSale(db,ref) {
  if (typeof ref !== 'string' || !/^SF-[A-F0-9]{24}$/.test(ref.toUpperCase())) fail('Fuel slip not found. Check the complete reference.',404);
  return found(db.prepare("SELECT * FROM fuel_sale_details WHERE slip_number=? AND fueling_status='FINALIZED'").get(ref.toUpperCase()));
}
export function publicSale(db,sale) {
  const payment=db.prepare("SELECT method,confirmed_poisha,confirmed_at FROM payments WHERE sale_id=? AND status='SUCCESS'").get(sale.id);
  // Deliberate allowlist: no staff information, sequential IDs, internal shifts or payment attempts.
  return { station: displayStation(db.prepare('SELECT name,address FROM fuel_stations WHERE id=1').get()), slip_number:sale.slip_number,
    receipt_number:sale.receipt_number,finalized_at:sale.finalized_at,fuel_name:sale.fuel_name,pump_number:sale.pump_number,
    nozzle_number:sale.nozzle_number,quantity_ml:sale.quantity_ml,price_poisha:sale.price_poisha,total_poisha:sale.total_poisha,
    payment_status:sale.payment_status,balance_poisha:sale.payment_status === 'PAID' ? 0 : sale.total_poisha,payment:payment || null };
}
