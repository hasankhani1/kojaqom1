import { seedIfEmpty } from '../server/seed.ts';

seedIfEmpty();
console.log(JSON.stringify({ ok: true, event: 'seed_completed', ts: new Date().toISOString() }));
