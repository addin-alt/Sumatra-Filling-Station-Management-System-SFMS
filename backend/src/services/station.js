import { transaction } from '../database.js';
import { fail, found, required, integer, choice, now } from './validation.js';
import { permit } from './auth.js';
import { displayStation } from './branding.js';

export const activeShift = db => foundShift(db.prepare('SELECT * FROM work_shifts WHERE closed_at IS NULL').get());
function foundShift(shift) { if (!shift) fail('The manager must open a work shift first.', 409); return shift; }
export function reservedStock(db, tankId) {
  return db.prepare("SELECT COALESCE(SUM(reserved_ml),0) AS total FROM fuel_sale_details WHERE tank_id=? AND fueling_status IN ('AUTHORIZED','DISPENSING')").get(tankId).total;
}

// =====================================================
// SECTION: STATION CONFIGURATION AND FUEL PRICE MANAGEMENT
// =====================================================
export function setupData(db) {
  const tanks = db.prepare('SELECT t.*, f.name AS fuel_name FROM storage_tanks t JOIN fuel_types f ON f.id=t.fuel_type_id').all()
    .map(t => ({...t, reserved_ml: reservedStock(db,t.id), available_ml: t.stock_ml-reservedStock(db,t.id)}));
  const nozzles = db.prepare(`SELECT n.*, p.number AS pump_number, t.number AS tank_number, f.name AS fuel_name,
    f.price_poisha, t.stock_ml FROM nozzles n JOIN pumps p ON p.id=n.pump_id
    JOIN storage_tanks t ON t.id=n.tank_id JOIN fuel_types f ON f.id=t.fuel_type_id`).all();
  return { station: displayStation(db.prepare('SELECT * FROM fuel_stations').get()), fuels: db.prepare('SELECT * FROM fuel_types').all(), tanks,
    pumps: db.prepare('SELECT * FROM pumps').all(), nozzles, shift: db.prepare('SELECT * FROM work_shifts WHERE closed_at IS NULL').get() || null };
}
export function saveStation(db, user, body) {
  permit(user,'MANAGER');
  db.prepare('UPDATE fuel_stations SET name=?, address=? WHERE id=1').run(required(body.name,'Station name',100),required(body.address,'Station address',250));
  return setupData(db).station;
}
export function saveFuel(db, user, body, id) {
  permit(user,'MANAGER');
  const name=required(body.name,'Fuel type',40), price=integer(body.price_poisha,'Price in poisha',1,1000000);
  if (id) { found(db.prepare('SELECT id FROM fuel_types WHERE id=?').get(id)); db.prepare('UPDATE fuel_types SET name=?,price_poisha=? WHERE id=?').run(name,price,id); }
  else id=Number(db.prepare('INSERT INTO fuel_types(name,price_poisha) VALUES (?,?)').run(name,price).lastInsertRowid);
  return db.prepare('SELECT * FROM fuel_types WHERE id=?').get(id);
}

// =====================================================
// SECTION: STORAGE TANK MANAGEMENT
// =====================================================
export function saveTank(db,user,body,id) {
  permit(user,'MANAGER');
  const number=required(body.number,'Tank number',30), fuel=integer(body.fuel_type_id,'Fuel type ID',1), capacity=integer(body.capacity_ml,'Capacity',1);
  return transaction(db, () => {
    found(db.prepare('SELECT id FROM fuel_types WHERE id=?').get(fuel));
    if (id) {
      const tank=found(db.prepare('SELECT * FROM storage_tanks WHERE id=?').get(id));
      if (tank.fuel_type_id !== fuel) fail('A tank’s fuel type is permanent. Create a new tank for another fuel.');
      if (capacity < tank.stock_ml) fail('Capacity cannot be below current stock.');
      db.prepare('UPDATE storage_tanks SET number=?,capacity_ml=? WHERE id=?').run(number,capacity,id);
    } else id=Number(db.prepare('INSERT INTO storage_tanks(station_id,number,fuel_type_id,capacity_ml) VALUES (1,?,?,?)').run(number,fuel,capacity).lastInsertRowid);
    return db.prepare('SELECT * FROM storage_tanks WHERE id=?').get(id);
  });
}

// =====================================================
// SECTION: PUMP MANAGEMENT AND NOZZLE MANAGEMENT
// =====================================================
export function savePump(db,user,body,id) {
  permit(user,'MANAGER'); const number=required(body.number,'Pump number',30);
  if (id) { found(db.prepare('SELECT id FROM pumps WHERE id=?').get(id)); db.prepare('UPDATE pumps SET number=? WHERE id=?').run(number,id); }
  else id=Number(db.prepare('INSERT INTO pumps(station_id,number) VALUES (1,?)').run(number).lastInsertRowid);
  return db.prepare('SELECT * FROM pumps WHERE id=?').get(id);
}
export function saveNozzle(db,user,body,id) {
  permit(user,'MANAGER');
  const number=required(body.number,'Nozzle number',30), pump=integer(body.pump_id,'Pump ID',1), tank=integer(body.tank_id,'Tank ID',1);
  const state=choice(body.state,['AVAILABLE','DISABLED'],'nozzle state');
  return transaction(db, () => {
    found(db.prepare('SELECT id FROM pumps WHERE id=?').get(pump)); found(db.prepare('SELECT id FROM storage_tanks WHERE id=?').get(tank));
    if (id) {
      const nozzle=found(db.prepare('SELECT * FROM nozzles WHERE id=?').get(id));
      if (nozzle.state === 'IN_USE') fail('Finish the active fueling operation before editing this nozzle.',409);
      db.prepare('UPDATE nozzles SET number=?,pump_id=?,tank_id=?,state=? WHERE id=?').run(number,pump,tank,state,id);
    } else id=Number(db.prepare('INSERT INTO nozzles(number,pump_id,tank_id,state) VALUES (?,?,?,?)').run(number,pump,tank,state).lastInsertRowid);
    return db.prepare('SELECT * FROM nozzles WHERE id=?').get(id);
  });
}

// =====================================================
// SECTION: FUEL DELIVERIES AND AUTHORIZED INVENTORY ADJUSTMENTS
// =====================================================
export function changeStock(db,user,body) {
  permit(user,'MANAGER');
  const type=choice(body.type,['DELIVERY','ADJUSTMENT'],'inventory transaction type');
  const quantity=integer(body.quantity_ml,'Quantity in millilitres',type === 'DELIVERY' ? 1 : -1000000000);
  if (quantity === 0) fail('Stock correction must change the quantity.');
  const reason=required(body.reason,'Delivery reference or correction reason',250);
  const tankId=integer(body.tank_id,'Tank ID',1);
  return transaction(db, () => {
    const tank=found(db.prepare('SELECT * FROM storage_tanks WHERE id=?').get(tankId));
    const stock=tank.stock_ml+quantity;
    if (stock < reservedStock(db,tankId)) fail('Stock cannot fall below fuel reserved for active sales.',409);
    if (stock > tank.capacity_ml) fail('This delivery or adjustment exceeds tank capacity.');
    // Ledger triggers maintain stock for application and direct owner changes.
    const id=db.prepare('INSERT INTO inventory_transactions(tank_id,staff_id,type,quantity_ml,reason,created_at) VALUES (?,?,?,?,?,?)').run(tankId,user.id,type,quantity,reason,now()).lastInsertRowid;
    return db.prepare('SELECT * FROM inventory_transactions WHERE id=?').get(id);
  });
}

// =====================================================
// SECTION: WORK SHIFT MANAGEMENT AND SHIFT RECONCILIATION
// =====================================================
export function shiftSummary(db,shift) {
  const collections=db.prepare(`SELECT COALESCE(SUM(CASE WHEN method='CASH' THEN confirmed_poisha ELSE 0 END),0) cash_poisha,
    COALESCE(SUM(CASE WHEN method='DIGITAL' THEN confirmed_poisha ELSE 0 END),0) digital_poisha FROM payments WHERE shift_id=? AND status='SUCCESS'`).get(shift.id);
  const sales=db.prepare(`SELECT COUNT(*) sale_count, COALESCE(SUM(quantity_ml),0) quantity_ml, COALESCE(SUM(total_poisha),0) sales_poisha,
    COALESCE(SUM(CASE WHEN payment_status='UNPAID' THEN total_poisha ELSE 0 END),0) unpaid_poisha FROM fuel_sale_details WHERE shift_id=? AND fueling_status='FINALIZED'`).get(shift.id);
  const attempts=db.prepare("SELECT COUNT(*) attempts, COALESCE(SUM(status='PENDING'),0) pending, COALESCE(SUM(status='FAILED'),0) failed FROM payments WHERE shift_id=?").get(shift.id);
  const expected=shift.opening_cash_poisha+collections.cash_poisha;
  return {...shift,...collections,...sales,...attempts,expected_cash_poisha:expected,difference_poisha:shift.closing_cash_poisha === null ? null : shift.closing_cash_poisha-expected};
}
export function shifts(db) { return db.prepare('SELECT * FROM work_shifts ORDER BY id DESC').all().map(shift=>shiftSummary(db,shift)); }
export function openShift(db,user,body) {
  permit(user,'MANAGER'); const cash=integer(body.opening_cash_poisha,'Opening cash');
  return transaction(db, () => {
    if (db.prepare('SELECT id FROM work_shifts WHERE closed_at IS NULL').get()) fail('A shift is already open.',409);
    const id=db.prepare('INSERT INTO work_shifts(station_id,manager_id,opened_at,opening_cash_poisha) VALUES (1,?,?,?)').run(user.id,now(),cash).lastInsertRowid;
    return shiftSummary(db,db.prepare('SELECT * FROM work_shifts WHERE id=?').get(id));
  });
}
export function closeShift(db,user,id,body) {
  permit(user,'MANAGER'); const cash=integer(body.closing_cash_poisha,'Counted cash');
  return transaction(db, () => {
    const shift=found(db.prepare('SELECT * FROM work_shifts WHERE id=?').get(id));
    if (shift.closed_at) fail('This shift is already closed.',409);
    if (db.prepare("SELECT id FROM fuel_sale_details WHERE shift_id=? AND fueling_status IN ('AUTHORIZED','DISPENSING')").get(id)
      || db.prepare("SELECT id FROM payments WHERE shift_id=? AND status='PENDING'").get(id)) fail('Resolve active fueling and pending payments before closing this shift.',409);
    db.prepare('UPDATE work_shifts SET closed_at=?,closing_cash_poisha=? WHERE id=?').run(now(),cash,id);
    return shiftSummary(db,db.prepare('SELECT * FROM work_shifts WHERE id=?').get(id));
  });
}
