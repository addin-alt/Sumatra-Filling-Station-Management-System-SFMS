import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync,readFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../src/database.js';
import { rootDirectory } from '../src/config.js';
import { applyMigration,normalizationMigration } from '../src/migrations.js';
import { totalPoisha } from '../src/services/validation.js';
import { publicSale } from '../src/services/sales.js';
import { transactionPdf } from '../src/services/documents.js';
import { report } from '../src/services/reports.js';

// =====================================================
// SECTION: ISOLATED LEGACY DATA WITH HISTORICAL FINANCIAL FACTS
// =====================================================
const sql=name=>readFileSync(join(rootDirectory,'backend/database/migrations',name),'utf8');
const tables=['fuel_stations','fuel_types','storage_tanks','pumps','nozzles','work_shifts','staff_users','fuel_sales','payments','inventory_transactions','auth_sessions'];
function legacy(path=':memory:') {
  const db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON; CREATE TABLE schema_migrations(name TEXT PRIMARY KEY,applied_at TEXT NOT NULL) STRICT;');
  for(const name of ['001_create_tables.sql','002_integrity_indexes.sql'])applyMigration(db,name,sql(name));
  db.exec(`INSERT INTO fuel_stations VALUES(1,'Historical station','Dhaka');
    INSERT INTO fuel_types VALUES(1,'Old petrol',12000),(2,'Other fuel',13000);
    INSERT INTO staff_users VALUES(1,'Manager','manager','MANAGER','preserved-hash-1',1),(2,'Attendant','attendant','ATTENDANT','preserved-hash-2',1),(3,'Cashier','cashier','CASHIER','preserved-hash-3',1);
    INSERT INTO storage_tanks VALUES(1,1,'T1',1,100000,97500),(2,1,'T2',2,100000,0);
    INSERT INTO pumps VALUES(1,1,'P1'),(2,1,'P2');
    INSERT INTO nozzles VALUES(1,1,1,'N1',2500,'AVAILABLE');
    INSERT INTO work_shifts VALUES(1,1,1,'2026-12-01T00:00:00.000Z','2026-12-01T01:00:00.000Z',10000,10000),(2,1,1,'2026-12-02T00:00:00.000Z',NULL,10000,NULL);`);
  const sale=db.prepare(`INSERT INTO fuel_sales(id,nozzle_id,tank_id,fuel_type_id,shift_id,attendant_id,fuel_name,pump_number,nozzle_number,price_poisha,preset_kind,preset_value,reserved_ml,quantity_ml,total_poisha,fueling_status,payment_status,authorized_at,finalized_at,slip_number,receipt_number)
    VALUES(?,1,1,1,1,2,'Old petrol','P1','N1',12000,'LITRES',1000,1000,?,?, 'FINALIZED',?,'2026-12-01T00:01:00.000Z','2026-12-01T00:02:00.000Z',?,?)`);
  sale.run(1,1000,12000,'PAID','SF-111111111111111111111111','RC-111111111111111111111111');
  sale.run(2,1000,12000,'PAID','SF-222222222222222222222222','RC-222222222222222222222222');
  sale.run(3,500,6000,'UNPAID','SF-333333333333333333333333',null);
  db.exec(`INSERT INTO payments VALUES
    (1,1,3,2,'CASH','SUCCESS',12000,12000,15000,3000,NULL,'2026-12-02T00:01:00.000Z','2026-12-02T00:01:00.000Z'),
    (2,2,3,2,'DIGITAL','FAILED',12000,0,NULL,NULL,'FAILED-REF','2026-12-02T00:02:00.000Z','2026-12-02T00:02:00.000Z'),
    (3,2,3,2,'DIGITAL','SUCCESS',12000,12000,NULL,NULL,'SUCCESS-REF','2026-12-02T00:03:00.000Z','2026-12-02T00:03:00.000Z'),
    (4,3,3,2,'DIGITAL','PENDING',6000,0,NULL,NULL,'PENDING-REF','2026-12-02T00:04:00.000Z',NULL);
    INSERT INTO inventory_transactions VALUES(1,1,NULL,1,'DELIVERY',100000,'Opening delivery','2026-12-01'),(2,1,1,2,'SALE',-1000,'First sale','2026-12-01'),(3,1,2,2,'SALE',-1000,'Second sale','2026-12-01'),(4,1,3,2,'SALE',-500,'Third sale','2026-12-01');
    INSERT INTO auth_sessions VALUES('preserved-session',1,'preserved-csrf','2099-01-01');`);
  return db;
}
function snapshot(db,normalized=false) {
  // Fixed test-owned table names; keys are sorted so view column order is immaterial.
  return Object.fromEntries(tables.map(table=>[table,db.prepare(`SELECT * FROM ${normalized&&table==='fuel_sales'?'fuel_sale_details':table} ORDER BY ${table==='auth_sessions'?'token_hash':'id'}`).all()
    .map(row=>Object.fromEntries(Object.entries(row).sort(([a],[b])=>a.localeCompare(b))))]));
}
function migrate(db){applyMigration(db,normalizationMigration,sql(normalizationMigration));}

// =====================================================
// SECTION: MIGRATION PRESERVATION, DERIVATION AND ROLLBACK
// =====================================================
test('Normalization preserves every legacy business/session field including receipts and separate shifts',()=>{
  const db=legacy();try {
    const before=snapshot(db);migrate(db);assert.deepEqual(snapshot(db,true),before);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_schema WHERE type='table'").get().n,12);
    const data=report(db,{from:'2026-12-02',to:'2026-12-02'});
    assert.equal(data.summary.cash_poisha,12000);assert.equal(data.summary.digital_poisha,12000);
    assert.equal(data.shifts.find(s=>s.id===2).expected_cash_poisha,22000);
    assert.ok(data.stock_checks.every(s=>s.variance_ml===0));assert.ok(data.meter_checks.every(s=>s.variance_ml===0));
  }finally{db.close();}
});

test('Derived amounts use exact integer rounding and cannot be independently written',()=>{
  const db=legacy();try {
    migrate(db);
    assert.equal(db.prepare('SELECT change_poisha FROM payments WHERE id=1').get().change_poisha,3000);
    assert.equal(db.prepare('SELECT confirmed_poisha FROM payments WHERE id=2').get().confirmed_poisha,0);
    assert.throws(()=>db.exec('UPDATE payments SET change_poisha=1 WHERE id=1'),/generated column/);
    assert.throws(()=>db.exec('UPDATE fuel_sales SET total_poisha=1 WHERE id=1'),/generated column/);
    assert.throws(()=>db.exec("UPDATE fuel_sales SET payment_status='PAID' WHERE id=3"),/no such column/);
    assert.equal(db.prepare("SELECT payment_status FROM fuel_sale_details WHERE id=3").get().payment_status,'UNPAID');
    db.exec("UPDATE payments SET status='FAILED',confirmed_at='2026-12-02T00:05:00.000Z' WHERE id=4");
    assert.equal(db.prepare("SELECT payment_status FROM fuel_sale_details WHERE id=3").get().payment_status,'UNPAID');
    const insert=db.prepare(`INSERT INTO fuel_sales(nozzle_id,tank_id,fuel_type_id,shift_id,attendant_id,fuel_name,pump_number,nozzle_number,price_poisha,preset_kind,preset_value,reserved_ml,quantity_ml,fueling_status,authorized_at)
      VALUES(1,1,1,2,2,'snapshot','P1','N1',?,'LITRES',1000000000,1000000000,?,'DISPENSING','2026-12-02')`);
    for(const [quantity,price] of [[1,500],[1,499],[12345,12345],[1000000000,1000000]]){
      const id=Number(insert.run(price,quantity).lastInsertRowid);
      assert.equal(db.prepare('SELECT total_poisha FROM fuel_sales WHERE id=?').get(id).total_poisha,totalPoisha(quantity,price));
      db.prepare("UPDATE fuel_sales SET fueling_status='FINALIZED',slip_number=?,finalized_at='2026-12-02' WHERE id=?").run('QA-'+id,id);
    }
  }finally{db.close();}
});

test('Historical supply, fuel name, price and receipt survive current configuration changes',async()=>{
  const db=legacy();try {
    migrate(db);const get=()=>db.prepare('SELECT * FROM fuel_sale_details WHERE id=1').get();const before=publicSale(db,get());
    db.exec("UPDATE nozzles SET pump_id=2,tank_id=2,number='RENAMED' WHERE id=1; UPDATE fuel_types SET name='New name',price_poisha=99999 WHERE id=1; UPDATE pumps SET number='NEW-P1' WHERE id=1;");
    assert.deepEqual(publicSale(db,get()),before);
    const pdf=await transactionPdf(publicSale(db,get()),'receipt','http://127.0.0.1:5050');assert.equal(pdf.subarray(0,4).toString(),'%PDF');
    assert.throws(()=>db.exec("UPDATE fuel_sales SET receipt_number='OTHER' WHERE id=1"),/cannot be changed/);
    assert.throws(()=>db.exec('UPDATE fuel_sales SET price_poisha=1 WHERE id=1'),/cannot be edited/);
  }finally{db.close();}
});

test('Normalization rollback restores old schema, rows, triggers and FK enforcement after DDL failure',()=>{
  const db=legacy();try {
    const before=snapshot(db),schema=db.prepare('SELECT * FROM sqlite_schema ORDER BY name').all();
    assert.throws(()=>applyMigration(db,normalizationMigration,sql(normalizationMigration)+'\nSELECT * FROM deliberate_missing_table;'),/no such table/);
    assert.deepEqual(snapshot(db),before);assert.deepEqual(db.prepare('SELECT * FROM sqlite_schema ORDER BY name').all(),schema);
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
    assert.throws(()=>db.exec('DELETE FROM fuel_sales WHERE id=1'),/cannot be deleted/);
  }finally{db.close();}
});

test('Normalization refuses inconsistent legacy financial data without silently changing it',()=>{
  const db=legacy();try {
    db.exec("UPDATE fuel_sales SET payment_status='UNPAID' WHERE id=1");const before=snapshot(db);
    assert.throws(()=>migrate(db),/status disagrees/);assert.deepEqual(snapshot(db),before);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM schema_migrations').get().n,2);
  }finally{db.close();}
});

test('A foreign key violation during rebuild rolls back the entire migration',()=>{
  const db=legacy();try {
    const before=snapshot(db);
    assert.throws(()=>applyMigration(db,normalizationMigration,sql(normalizationMigration)+"\nINSERT INTO pumps VALUES(99,999,'INVALID');"),/foreign key check failed/);
    assert.deepEqual(snapshot(db),before);
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM schema_migrations').get().n,2);
  }finally{db.close();}
});

test('Foreign keys and immutable stock/payment history remain enforced after normalization',()=>{
  const db=legacy();try {
    migrate(db);
    assert.throws(()=>db.exec("INSERT INTO pumps VALUES(3,999,'invalid')"),/FOREIGN KEY/);
    assert.throws(()=>db.exec('DELETE FROM payments WHERE id=2'),/cannot be deleted/);
    assert.throws(()=>db.exec('UPDATE inventory_transactions SET quantity_ml=5 WHERE id=1'),/cannot be edited/);
    assert.throws(()=>db.exec("INSERT INTO inventory_transactions VALUES(5,2,3,2,'SALE',-1,'bad','now')"),/must match/);
    assert.throws(()=>db.exec('UPDATE storage_tanks SET stock_ml=100001 WHERE id=1'),/CHECK/);
    assert.throws(()=>db.exec("INSERT INTO payments(sale_id,cashier_id,shift_id,method,status,attempted_poisha,provider_reference,attempted_at) VALUES(3,3,2,'DIGITAL','PENDING',1,'WRONG','now')"),/must match/);
  }finally{db.close();}
});

test('Legacy approval gate is read-only; approved isolated migration, restart and SQLite backup preserve records',()=>{
  const directory=mkdtempSync(join(tmpdir(),'sfms-normalization-'));const path=join(directory,'legacy.db');let db;
  try {
    db=legacy(path);const before=snapshot(db);db.close();db=null;
    const bytes=readFileSync(path);assert.throws(()=>openDatabase(path),/awaits owner approval/);assert.deepEqual(readFileSync(path),bytes);
    db=openDatabase(path,{approveNormalization:true});assert.deepEqual(snapshot(db,true),before);
    const migrations=db.prepare('SELECT * FROM schema_migrations ORDER BY name').all();db.close();
    db=openDatabase(path);assert.deepEqual(db.prepare('SELECT * FROM schema_migrations ORDER BY name').all(),migrations);
    const backup=join(directory,'backup.db');db.prepare('VACUUM INTO ?').run(backup);db.close();
    db=openDatabase(backup);assert.deepEqual(snapshot(db,true),before);assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  }finally{db?.close();rmSync(directory,{recursive:true,force:true});}
});
