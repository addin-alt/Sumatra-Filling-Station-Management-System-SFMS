import { openDatabase } from '../backend/src/database.js';
import { config } from '../backend/src/config.js';
import { clearDemonstrationTransactions } from '../backend/src/maintenance.js';

// =====================================================
// SECTION: EXPLICIT OWNER APPROVED DATABASE MIGRATION
// =====================================================
const args=process.argv.slice(2);
if(!['--approve-normalization','--approve-maintenance'].includes(args[0]) || args.length>2 || (args[1] && args[1]!=='--clear-demo-transactions')) {
  throw new Error('After owner authorization run npm run migrate -- --approve-maintenance [--clear-demo-transactions]. No backup is created.');
}
const db=openDatabase(config.databasePath,{approveNormalization:true});
try {
  console.log(`Migrations complete: ${config.databasePath}`);
  if(args.includes('--clear-demo-transactions'))console.log('Cleared demonstration rows:',clearDemonstrationTransactions(db));
  console.log('Integrity:',db.prepare('PRAGMA integrity_check').all());
  console.log('Foreign key violations:',db.prepare('PRAGMA foreign_key_check').all());
}finally{db.close();}
