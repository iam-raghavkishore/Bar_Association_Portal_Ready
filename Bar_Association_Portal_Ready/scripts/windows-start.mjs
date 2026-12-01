import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { openDatabase } from './local-db.mjs';

const data = resolve(process.env.PORTAL_DATA_DIR || resolve(process.env.LOCALAPPDATA || '.', 'BarAssociationPortal'));
process.env.PORTAL_DATA_DIR = data;
const database = openDatabase(process.env.PORTAL_DB || resolve(data, 'portal.sqlite'));
const admin = database.raw.prepare("SELECT 1 FROM users WHERE role='superadmin' AND id NOT LIKE 'preview-%' LIMIT 1").get();
database.raw.close();
if (!admin) {
  console.log('First start: create your private office administrator account.');
  const setup = spawnSync(process.execPath, ['scripts/admin-setup.mjs'], {stdio: 'inherit'});
  if (setup.status !== 0) process.exit(setup.status || 1);
}
process.env.HOST = '127.0.0.1';
process.env.PORT = '3000';
process.env.PORTAL_OPEN_BROWSER = '1';
console.log('Keep this window open while using the portal.');
await import('./local.mjs');
