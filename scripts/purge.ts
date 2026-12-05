import { initSchema } from '../server/db.ts';
import { runDataPurge } from '../server/maintenance.ts';

initSchema();

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const retentionArg = args.find((a) => a.startsWith('--retention-days='));
const auditArg = args.find((a) => a.startsWith('--audit-days='));

const result = runDataPurge({
  dryRun,
  retentionDays: retentionArg ? Number(retentionArg.split('=')[1]) : undefined,
  auditRetentionDays: auditArg ? Number(auditArg.split('=')[1]) : undefined,
});

console.log(JSON.stringify({ ok: true, event: 'purge_completed', ...result }, null, 2));
