import { DatabaseSync } from 'node:sqlite';
import { existsSync,mkdirSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { config,rootDirectory } from '../backend/src/config.js';

// =====================================================
// SECTION: CONSISTENT SQLITE BACKUP
// =====================================================
if (!existsSync(config.databasePath)) throw new Error('Start SFMS once before backing up its database.');
const destination=resolve(rootDirectory,process.argv[2] || `backups/sfms-${new Date().toISOString().replaceAll(':','-')}.db`);
if (existsSync(destination)) throw new Error('Backup destination already exists. Choose a new filename.');
mkdirSync(dirname(destination),{recursive:true});
const db=new DatabaseSync(config.databasePath,{readOnly:true});
try {
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
  db.prepare('VACUUM INTO ?').run(destination);
}finally{db.close();}
console.log(`Consistent SQLite backup created: ${destination}`);
