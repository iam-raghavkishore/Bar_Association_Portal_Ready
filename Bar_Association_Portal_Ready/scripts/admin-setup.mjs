import readline from 'node:readline/promises';
import { Writable } from 'node:stream';
import { resolve } from 'node:path';
import { stdin, stdout } from 'node:process';
import { openDatabase } from './local-db.mjs';
import { db, provision } from '../server/core.js';
import { staffAccount } from '../server/auth.js';

if (!stdin.isTTY) throw new Error('Run admin setup in an interactive terminal.');
let hideInput = false;
const output = new Writable({write(chunk,encoding,done) {
  if (!hideInput) stdout.write(chunk,encoding);
  done();
}});
const terminal = readline.createInterface({input:stdin,output,terminal:true});
let database;
try {
  const root = resolve(process.env.PORTAL_DATA_DIR || '.data');
  const env = {...process.env,DB:openDatabase(process.env.PORTAL_DB || root + '/portal.sqlite')};
  database = env.DB;
  if (env.PORTAL_MODE === 'production' && !/^[a-f0-9]{64}$/i.test(env.PORTAL_ENCRYPTION_KEY || '')) {
    throw new Error('Configure the production encryption key before creating accounts.');
  }
  const store = db(env);
  await provision(store,env);
  if (await store.first("SELECT id FROM users WHERE role='superadmin' AND id NOT LIKE 'preview-%'")) {
    throw new Error('An administrator already exists. Sign in to manage additional office accounts.');
  }
  const name = await terminal.question('Administrator name: ');
  const email = await terminal.question('Administrator email: ');
  stdout.write('Choose a password (12–128 characters, input hidden): ');
  hideInput = true;
  const password = await terminal.question('');
  stdout.write('\nConfirm password (input hidden): ');
  const confirmation = await terminal.question('');
  hideInput = false;
  stdout.write('\n');
  if (password !== confirmation) throw new Error('Passwords do not match.');
  const result = await staffAccount(store,env,null,{name,email,password},true);
  console.log('\nAdministrator created. Add the following key to Google Authenticator, Microsoft Authenticator or another TOTP app.');
  console.log('Account: ' + email.trim());
  console.log('Setup key: ' + result.authenticator_key);
  console.log('Use a time-based token with 6 digits, SHA-1 and a 30-second period.');
  console.log('Keep the key private. Sign in at /#/office-login with your email, password and current authenticator code.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  terminal.close();
  database?.raw.close();
}
