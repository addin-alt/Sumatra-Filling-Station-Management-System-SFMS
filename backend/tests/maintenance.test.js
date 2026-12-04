import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../src/database.js';
import { clearDemonstrationTransactions } from '../src/maintenance.js';
import { report } from '../src/services/reports.js';

// =====================================================
// SECTION: DIRECT SQL FIXTURES WITHOUT APPLICATION SERVICES
// =====================================================
function setup(db) {
  db.exec(`INSERT INTO work_shifts(station_id,manager_id,opened_at,opening_cash_poisha) VALUES(1,1,'2026-12-02T00:00:00.000Z',10000);
    INSERT INTO inventory_transactions(tank_id,staff_id,type,quantity_ml,reason,created_at) VALUES(1,1,'DELIVERY',10000,'Owner delivery','2026-12-02T00:00:00.000Z');`);
}
function sale(db,quantity=1000) {
  return Number(db.prepare(`INSERT INTO fuel_sales(nozzle_id,tank_id,fuel_type_id,shift_id,attendant_id,fuel_name,pump_number,nozzle_number,price_poisha,preset_kind,preset_value,reserved_ml,quantity_ml,fueling_status,authorized_at,finalized_at,slip_number)
    VALUES(1,1,1,1,2,'Petrol','P-01','N-01',12000,'LITRES',10000,10000,?,'FINALIZED','2026-12-02T00:01:00.000Z','2026-12-02T00:02:00.000Z','SF-'||hex(randomblob(12)))`).run(quantity).lastInsertRowid);
}
function cash(db,id) {
  return Number(db.prepare(`INSERT INTO payments(sale_id,cashier_id,shift_id,method,status,attempted_poisha,tendered_poisha,attempted_at,confirmed_at)
    SELECT id,3,1,'CASH','SUCCESS',total_poisha,100000,'2026-12-02T00:03:00.000Z','2026-12-02T00:03:00.000Z' FROM fuel_sales WHERE id=?`).run(id).lastInsertRowid);
}
const row=(db,table,id)=>db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id);
function check(db) {
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  const data=report(db,{from:'2026-12-02',to:'2026-12-02'});
  assert.ok(data.stock_checks.every(t=>t.variance_ml===0));assert.ok(data.meter_checks.every(n=>n.variance_ml===0));
  return data;
}

// =====================================================
// SECTION: OWNER CRUD WITH BOTH SQLITE RECURSION SETTINGS
// =====================================================
for(const recursive of [0,1])test(`Direct sale CRUD synchronizes ledger, cash, receipt and meter (recursive_triggers=${recursive})`,()=>{
  const db=openDatabase(':memory:');try {
    db.exec(`PRAGMA recursive_triggers=${recursive}`);setup(db);const id=sale(db),payment=cash(db,id);
    assert.equal(row(db,'storage_tanks',1).stock_ml,9000);assert.equal(row(db,'nozzles',1).meter_ml,1000);
    const receipt=row(db,'fuel_sales',id).receipt_number;assert.match(receipt,/^RC-[A-F0-9]{24}$/);
    db.prepare('UPDATE fuel_sales SET quantity_ml=2000,slip_number=? WHERE id=?').run('SF-AAAAAAAAAAAAAAAAAAAAAAAA',id);
    assert.equal(row(db,'storage_tanks',1).stock_ml,8000);assert.equal(row(db,'nozzles',1).meter_ml,2000);
    assert.equal(row(db,'payments',payment).attempted_poisha,24000);assert.equal(row(db,'payments',payment).confirmed_poisha,24000);
    assert.equal(row(db,'payments',payment).change_poisha,76000);assert.equal(row(db,'fuel_sales',id).receipt_number,receipt);
    assert.equal(check(db).shifts[0].expected_cash_poisha,34000);
    db.prepare('DELETE FROM fuel_sales WHERE id=?').run(id);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM payments').get().n,0);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM inventory_transactions WHERE type='SALE'").get().n,0);
    assert.equal(row(db,'storage_tanks',1).stock_ml,10000);assert.equal(row(db,'nozzles',1).meter_ml,0);
    assert.equal(check(db).summary.sale_count,0);
  }finally{db.close();}
});

test('Direct ledger updates and deletes synchronize dependent sales and reject impossible balances',()=>{
  const db=openDatabase(':memory:');try {
    db.exec('PRAGMA recursive_triggers=ON');
    setup(db);const id=sale(db);cash(db,id);
    db.exec('UPDATE inventory_transactions SET quantity_ml=12000 WHERE id=1');
    db.prepare("UPDATE inventory_transactions SET quantity_ml=-2000 WHERE sale_id=?").run(id);
    assert.equal(row(db,'fuel_sales',id).quantity_ml,2000);assert.equal(row(db,'storage_tanks',1).stock_ml,10000);
    assert.equal(row(db,'nozzles',1).meter_ml,2000);
    assert.throws(()=>db.exec('DELETE FROM inventory_transactions WHERE id=1'),/CHECK|must match/);
    assert.equal(row(db,'storage_tanks',1).stock_ml,10000);
    db.prepare('DELETE FROM inventory_transactions WHERE sale_id=?').run(id);
    assert.equal(row(db,'fuel_sales',id),undefined);assert.equal(db.prepare('SELECT COUNT(*) n FROM payments').get().n,0);
    db.exec('DELETE FROM inventory_transactions WHERE id=1');assert.equal(row(db,'storage_tanks',1).stock_ml,0);check(db);
  }finally{db.close();}
});

test('Owner payment insert, update, reassignment and deletion derive status and receipt availability',()=>{
  const db=openDatabase(':memory:');try {
    db.exec('PRAGMA recursive_triggers=ON');
    setup(db);const first=sale(db),second=sale(db);
    const payment=Number(db.prepare(`INSERT INTO payments(sale_id,cashier_id,shift_id,method,status,attempted_poisha,provider_reference,attempted_at) VALUES(?,3,1,'DIGITAL','PENDING',12000,'OWNER-1','2026-12-02T00:03:00.000Z')`).run(first).lastInsertRowid);
    assert.equal(row(db,'fuel_sale_details',first).payment_status,'UNPAID');
    assert.throws(()=>cash(db,first),/pending|successful/);
    db.prepare("UPDATE payments SET status='FAILED',confirmed_at='2026-12-02T00:04:00.000Z' WHERE id=?").run(payment);
    assert.equal(row(db,'payments',payment).confirmed_poisha,0);
    db.prepare("UPDATE payments SET status='SUCCESS' WHERE id=?").run(payment);
    assert.equal(row(db,'fuel_sale_details',first).payment_status,'PAID');assert.ok(row(db,'fuel_sales',first).receipt_number);
    db.prepare('UPDATE payments SET sale_id=? WHERE id=?').run(second,payment);
    assert.equal(row(db,'fuel_sales',first).receipt_number,null);assert.ok(row(db,'fuel_sales',second).receipt_number);
    db.prepare("UPDATE fuel_sales SET receipt_number='RC-OWNER-CORRECTED' WHERE id=?").run(second);
    assert.equal(row(db,'fuel_sales',second).receipt_number,'RC-OWNER-CORRECTED');
    db.prepare('DELETE FROM payments WHERE id=?').run(payment);
    assert.equal(row(db,'fuel_sale_details',second).payment_status,'UNPAID');assert.equal(row(db,'fuel_sales',second).receipt_number,null);
    assert.equal(check(db).summary.digital_poisha,0);
  }finally{db.close();}
});

test('Owner changes retain FK enforcement, generated fields and atomic rollback',()=>{
  const db=openDatabase(':memory:');try {
    setup(db);const id=sale(db),payment=cash(db,id);
    assert.throws(()=>db.exec("INSERT INTO pumps(station_id,number) VALUES(999,'BAD')"),/FOREIGN KEY/);
    assert.throws(()=>db.exec('DELETE FROM work_shifts WHERE id=1'),/FOREIGN KEY/);
    assert.throws(()=>db.exec('UPDATE payments SET confirmed_poisha=1'),/generated column/);
    assert.throws(()=>db.exec('UPDATE fuel_sales SET total_poisha=1'),/generated column/);
    assert.throws(()=>db.exec('UPDATE storage_tanks SET stock_ml=123 WHERE id=1'),/must match/);
    assert.throws(()=>db.exec('UPDATE nozzles SET meter_ml=123 WHERE id=1'),/must match/);
    db.prepare('UPDATE payments SET tendered_poisha=12000 WHERE id=?').run(payment);
    assert.throws(()=>db.prepare('UPDATE fuel_sales SET quantity_ml=2000 WHERE id=?').run(id),/CHECK/);
    assert.equal(row(db,'fuel_sales',id).quantity_ml,1000);assert.equal(row(db,'storage_tanks',1).stock_ml,9000);
    db.exec('BEGIN IMMEDIATE');db.prepare('DELETE FROM fuel_sales WHERE id=?').run(id);db.exec('ROLLBACK');
    assert.ok(row(db,'payments',payment));assert.equal(row(db,'storage_tanks',1).stock_ml,9000);check(db);
  }finally{db.close();}
});

test('Direct active-sale changes preserve reservations and nozzle state; closed shifts reject pending work',()=>{
  const db=openDatabase(':memory:');try {
    setup(db);
    db.exec(`INSERT INTO fuel_sales(nozzle_id,tank_id,fuel_type_id,shift_id,attendant_id,fuel_name,pump_number,nozzle_number,price_poisha,preset_kind,preset_value,reserved_ml,authorized_at)
      VALUES(1,1,1,1,2,'Petrol','P-01','N-01',12000,'LITRES',9000,9000,'2026-12-02');`);
    assert.equal(row(db,'nozzles',1).state,'IN_USE');
    assert.throws(()=>db.exec('UPDATE fuel_sales SET reserved_ml=11000'),/reservations/);
    assert.throws(()=>db.exec('UPDATE inventory_transactions SET quantity_ml=8000'),/reservations/);
    assert.throws(()=>db.exec("UPDATE nozzles SET state='DISABLED' WHERE id=1"),/must match/);
    assert.throws(()=>db.exec("UPDATE work_shifts SET closed_at='2026-12-02' WHERE id=1"),/Resolve active/);
    db.exec('DELETE FROM fuel_sales');assert.equal(row(db,'nozzles',1).state,'AVAILABLE');check(db);
  }finally{db.close();}
});

test('Historical sale reassignment updates both tanks/meters and deletion respects capacity',()=>{
  const db=openDatabase(':memory:');try {
    setup(db);const id=sale(db);cash(db,id);
    db.exec("INSERT INTO inventory_transactions(tank_id,staff_id,type,quantity_ml,reason,created_at) VALUES(2,1,'DELIVERY',10000,'Second tank','2026-12-02');");
    db.prepare("UPDATE fuel_sales SET nozzle_id=2,tank_id=2,fuel_type_id=2,fuel_name='Octane',nozzle_number='N-02',price_poisha=12500 WHERE id=?").run(id);
    assert.equal(row(db,'storage_tanks',1).stock_ml,10000);assert.equal(row(db,'storage_tanks',2).stock_ml,9000);
    assert.equal(row(db,'nozzles',1).meter_ml,0);assert.equal(row(db,'nozzles',2).meter_ml,1000);
    assert.equal(db.prepare('SELECT attempted_poisha FROM payments WHERE sale_id=?').get(id).attempted_poisha,12500);check(db);
    db.exec('UPDATE storage_tanks SET capacity_ml=9000 WHERE id=2');
    assert.throws(()=>db.prepare('DELETE FROM fuel_sales WHERE id=?').run(id),/CHECK/);
    assert.ok(row(db,'fuel_sales',id));assert.equal(row(db,'storage_tanks',2).stock_ml,9000);
    db.exec('UPDATE storage_tanks SET capacity_ml=10000 WHERE id=2');
    db.prepare('DELETE FROM fuel_sales WHERE id=?').run(id);check(db);
  }finally{db.close();}
});

test('Explicit cleanup is atomic and preserves configuration, disabled nozzles, users and passwords',()=>{
  const db=openDatabase(':memory:');try {
    setup(db);cash(db,sale(db));db.exec("UPDATE nozzles SET state='DISABLED' WHERE id=2; INSERT INTO auth_sessions VALUES('session',1,'csrf','2099');");
    const staff=db.prepare('SELECT * FROM staff_users').all(),migrations=db.prepare('SELECT * FROM schema_migrations').all();
    const triggers=db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='trigger' ORDER BY name").all();
    db.exec("CREATE TRIGGER fail_clear BEFORE DELETE ON work_shifts BEGIN SELECT RAISE(ABORT,'Injected cleanup failure'); END;");
    assert.throws(()=>clearDemonstrationTransactions(db),/Injected/);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM payments').get().n,1);assert.equal(row(db,'storage_tanks',1).stock_ml,9000);
    db.exec('DROP TRIGGER fail_clear');assert.deepEqual(db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='trigger' ORDER BY name").all(),triggers);
    const counts=clearDemonstrationTransactions(db);assert.equal(counts.fuel_sales,1);assert.equal(counts.auth_sessions,1);
    assert.deepEqual(db.prepare('SELECT * FROM staff_users').all(),staff);assert.deepEqual(db.prepare('SELECT * FROM schema_migrations').all(),migrations);
    assert.deepEqual(db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='trigger' ORDER BY name").all(),triggers);
    for(const table of ['payments','inventory_transactions','fuel_sales','work_shifts','auth_sessions'])assert.equal(db.prepare(`SELECT COUNT(*) n FROM ${table}`).get().n,0);
    assert.equal(row(db,'storage_tanks',1).stock_ml,0);assert.equal(row(db,'nozzles',1).meter_ml,0);assert.equal(row(db,'nozzles',2).state,'DISABLED');check(db);
  }finally{db.close();}
});

test('Independent editor connection CRUD persists after restart without automatic clearing',()=>{
  const directory=mkdtempSync(join(tmpdir(),'sfms-owner-crud-')),path=join(directory,'test.db');let db;
  try {
    db=openDatabase(path);const staff=db.prepare('SELECT * FROM staff_users').all();db.close();
    db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON');setup(db);const id=sale(db);cash(db,id);db.close();
    db=openDatabase(path);assert.equal(row(db,'fuel_sale_details',id).payment_status,'PAID');assert.deepEqual(db.prepare('SELECT * FROM staff_users').all(),staff);check(db);
    clearDemonstrationTransactions(db);db.close();db=openDatabase(path);assert.deepEqual(db.prepare('SELECT * FROM staff_users').all(),staff);
    setup(db);sale(db);db.close();db=openDatabase(path);assert.equal(db.prepare('SELECT COUNT(*) n FROM fuel_sales').get().n,1);check(db);
  }finally{db?.close();rmSync(directory,{recursive:true,force:true});}
});
