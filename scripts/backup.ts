import { initSchema } from '../server/db.ts';
import { createDatabaseBackup } from '../server/maintenance.ts';

initSchema();
const label = process.argv[2] || 'cli';
const result = await createDatabaseBackup(label);
console.log(JSON.stringify({ ok: true, event: 'backup_created', ...result }, null, 2));
