import fs from 'node:fs';
import { db, getDatabaseFilePath, initSchema } from '../server/db.ts';
import { createDatabaseBackup, resolveSafeBackupPath, verifyBackupIntegrity } from '../server/maintenance.ts';

const filename = process.argv[2];
if (!filename) {
  console.error('Usage: npm run db:restore -- <kojaqom-backup-xxxx.sqlite>');
  process.exit(1);
}

const dbPath = getDatabaseFilePath();
if (dbPath === ':memory:') {
  console.error('Cannot restore into :memory: database.');
  process.exit(1);
}

initSchema();
const sourcePath = resolveSafeBackupPath(filename);
const check = verifyBackupIntegrity(filename);
if (!check.ok) {
  console.error(JSON.stringify({ ok: false, error: check.error || 'Backup integrity check failed', check }));
  process.exit(1);
}

// Create safety snapshot of current live database before swapping
const preSnapshot = await createDatabaseBackup('pre-restore');
db.close();

// Remove stale WAL/SHM files so restored SQLite opens cleanly
for (const suffix of ['-wal', '-shm']) {
  const walFile = `${dbPath}${suffix}`;
  if (fs.existsSync(walFile)) {
    fs.unlinkSync(walFile);
  }
}

fs.copyFileSync(sourcePath, dbPath);
console.log(
  JSON.stringify(
    {
      ok: true,
      event: 'database_restored',
      restored_from: filename,
      safety_backup: preSnapshot.filename,
      note: 'Restart the Node.js application (e.g. touch tmp/restart.txt on cPanel Passenger) to serve restored data.',
    },
    null,
    2
  )
);
