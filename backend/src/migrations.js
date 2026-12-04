// =====================================================
// SECTION: NORMALIZATION PREFLIGHT AND ATOMIC TABLE REBUILD
// =====================================================
export const normalizationMigration='003_normalize_financial_attributes.sql';

export function validateLegacyFinancialData(db) {
  const reject=message=>{throw new Error(`Normalization refused: ${message}. Original records must be reviewed, never silently repaired.`);};
  for(const sale of db.prepare('SELECT * FROM fuel_sales').all()) {
    if(sale.price_poisha<1 || sale.price_poisha>1000000 || sale.reserved_ml<1 || sale.reserved_ml>1000000000)reject('sale exceeds supported integer calculation bounds');
    const total=Number((BigInt(sale.quantity_ml)*BigInt(sale.price_poisha)+500n)/1000n);
    if(total!==sale.total_poisha)reject('stored sale total differs from exact rounded total');
    const successful=db.prepare("SELECT COUNT(*) n FROM payments WHERE sale_id=? AND status='SUCCESS'").get(sale.id).n;
    if(sale.payment_status!==(successful?'PAID':'UNPAID') || successful>1)reject('sale status disagrees with successful payments');
    if(Boolean(sale.receipt_number)!==Boolean(successful))reject('receipt and settlement disagree');
  }
  for(const p of db.prepare('SELECT * FROM payments').all()) {
    if(p.confirmed_poisha!==(p.status==='SUCCESS'?p.attempted_poisha:0))reject('confirmed payment amount differs');
    const change=p.method==='CASH'?p.tendered_poisha-p.attempted_poisha:null;
    if(p.change_poisha!==change || (p.method==='DIGITAL' && p.tendered_poisha!==null))reject('cash change or digital tender cannot be preserved by derivation');
  }
  if(db.prepare(`SELECT 1 FROM inventory_transactions i JOIN fuel_sales s ON s.id=i.sale_id
    WHERE i.type='SALE' AND (s.fueling_status!='FINALIZED' OR i.tank_id!=s.tank_id OR i.quantity_ml!=-s.quantity_ml) LIMIT 1`).get())reject('inventory deduction does not match historical sale');
}

export function applyMigration(db,name,sql) {
  const rebuild=name===normalizationMigration;
  // Keep foreign keys enabled; defer references only during the table rebuild.
  db.exec('PRAGMA foreign_keys=ON');
  try {
    db.exec('BEGIN IMMEDIATE');
    try {
      if(rebuild)db.exec('PRAGMA defer_foreign_keys=ON');
      if(!db.prepare('SELECT name FROM schema_migrations WHERE name=?').get(name)) {
        if(rebuild)validateLegacyFinancialData(db);
        db.exec(sql);
        if(db.prepare('PRAGMA foreign_key_check').all().length)throw new Error('Migration foreign key check failed');
        // New parents have been checked. Release deferred DROP counters;
        // foreign key enforcement itself remains enabled throughout.
        if(rebuild)db.exec('PRAGMA defer_foreign_keys=OFF');
        db.prepare('INSERT INTO schema_migrations VALUES (?,?)').run(name,new Date().toISOString());
      }
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
  }finally{db.exec('PRAGMA foreign_keys=ON');}
}
