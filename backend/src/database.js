import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { hashPassword } from './services/passwords.js';
import { applyMigration,normalizationMigration } from './migrations.js';

// =====================================================
// SECTION: DATABASE CONNECTION AND TRANSACTIONS
// =====================================================
export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = work(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
export function openDatabase(path = config.databasePath,{approveNormalization=false}={}) {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
    // Some external filesystems assign a new inode when an empty file first grows.
    // Write SQLite's initial page and reopen before running multiple migrations.
    // Existing nonempty databases and their records are never reinitialized.
    if(!existsSync(path) || statSync(path).size===0) {
      const initial=new DatabaseSync(path);
      try{initial.exec('PRAGMA foreign_keys=ON; PRAGMA user_version = 0');}finally{initial.close();}
    }
  }
  const db = new DatabaseSync(path);
  try {
    // Existing databases require explicit owner approval; ordinary startup must
    // not silently migrate the operational database or a restored legacy backup.
    const existing=db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='fuel_sales'").get();
    if(existing && !approveNormalization && !db.prepare('SELECT 1 FROM schema_migrations WHERE name=?').get(normalizationMigration)) {
      throw new Error('Normalization migration awaits owner approval. After authorization run npm run migrate -- --approve-maintenance. No migration was applied and no backup was created.');
    }
    db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = DELETE; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 5000;');
    migrate(db);
    seed(db);
    return db;
  }catch(error){db.close();throw error;}
}

// =====================================================
// SECTION: AUTOMATIC DATABASE INITIALIZATION AND MIGRATIONS
// =====================================================
function migrate(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL) STRICT');
  const directory = fileURLToPath(new URL('../database/migrations/', import.meta.url));
  // External macOS volumes may create ._ metadata files beside SQL; never execute those.
  for (const name of readdirSync(directory).filter(name => /^\d{3}_[a-z0-9_]+\.sql$/.test(name)).sort()) {
    if(!db.prepare('SELECT name FROM schema_migrations WHERE name=?').get(name))applyMigration(db,name,readFileSync(`${directory}/${name}`,'utf8'));
  }
}

// =====================================================
// SECTION: REPEATABLE DEMONSTRATION DATA
// =====================================================
function seed(db) {
  // Existing station means initialization already ran; never reset passwords or operations.
  transaction(db, () => {
    if (db.prepare('SELECT id FROM fuel_stations WHERE id = 1').get()) return;
    db.prepare('INSERT INTO fuel_stations VALUES (1, ?, ?)').run('Sumatra Filling Station', 'Dhaka, Bangladesh · University demonstration');
    const users = [['Station Manager','manager','MANAGER'],['Fuel Attendant','attendant','ATTENDANT'],['Cashier','cashier','CASHIER']];
    for (const [name, username, role] of users) {
      const password = process.env[`DEMO_${role}_PASSWORD`] || `${username === 'manager' ? 'Manager' : username === 'attendant' ? 'Attendant' : 'Cashier'}@12345`;
      db.prepare('INSERT INTO staff_users(name, username, role, password_hash) VALUES (?, ?, ?, ?)').run(name, username, role, hashPassword(password));
    }
    db.exec("INSERT INTO fuel_types VALUES (1,'Petrol',12000),(2,'Octane',12500),(3,'Diesel',10500);");
    db.exec("INSERT INTO storage_tanks VALUES (1,1,'T-01',1,20000000,0),(2,1,'T-02',2,15000000,0),(3,1,'T-03',3,30000000,0);");
    db.exec("INSERT INTO pumps VALUES (1,1,'P-01'),(2,1,'P-02');");
    db.exec("INSERT INTO nozzles(id,pump_id,tank_id,number) VALUES (1,1,1,'N-01'),(2,1,2,'N-02'),(3,2,3,'N-03'),(4,2,1,'N-04');");
    // Tanks start empty. Managers record deliveries so all stock has traceable origins.
  });
}
