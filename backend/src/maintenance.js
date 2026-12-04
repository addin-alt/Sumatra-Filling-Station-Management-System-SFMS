import { transaction } from './database.js';

// =====================================================
// SECTION: EXPLICIT ATOMIC DEMONSTRATION TRANSACTION CLEANUP
// =====================================================
export function clearDemonstrationTransactions(db) {
  if(db.prepare('PRAGMA foreign_keys').get().foreign_keys!==1)throw new Error('Cleanup requires foreign key enforcement.');
  return transaction(db,()=>{
    // Wholesale clearing has no meaningful intermediate stock balance. Suspend
    // our synchronization triggers only inside this transaction, then restore
    // their definitions before commit. FK/CHECK/unique rules stay enabled.
    const triggers=db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='trigger' AND name GLOB 'owner_*'").all();
    for(const trigger of triggers)db.exec(`DROP TRIGGER "${trigger.name}"`);
    const counts={};
    for(const table of ['payments','inventory_transactions','fuel_sales','work_shifts','auth_sessions']) {
      counts[table]=db.prepare(`SELECT COUNT(*) n FROM ${table}`).get().n;
      db.exec(`DELETE FROM ${table}`);
    }
    db.exec("UPDATE storage_tanks SET stock_ml=0; UPDATE nozzles SET meter_ml=0,state=CASE WHEN state='IN_USE' THEN 'AVAILABLE' ELSE state END;");
    for(const trigger of triggers)db.exec(trigger.sql);
    if(db.prepare('PRAGMA foreign_key_check').all().length)throw new Error('Cleanup foreign key check failed');
    return counts;
  });
}
