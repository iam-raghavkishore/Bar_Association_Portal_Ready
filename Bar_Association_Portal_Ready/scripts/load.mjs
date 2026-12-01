import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { randomBytes } from 'node:crypto';
import { digest, now, plus } from '../server/core.js';
import { openDatabase } from './local-db.mjs';

const clients = process.argv.slice(2).map(Number);
if (!clients.length) clients.push(100, 250, 500);
if (clients.some((n) => !Number.isInteger(n) || n < 1 || n > 10000)) {
  throw new Error('Pass concurrency levels between 1 and 10,000.');
}
const directory = await mkdtemp(join(tmpdir(),'bar-load-'));
const filename = join(directory,'portal.sqlite');
const total = Math.max(10000,...clients);
const cookies = [];
let server;
try {
  const {raw} = openDatabase(filename);
  const account = raw.prepare("INSERT INTO users(id,name,email,password,role,created_at,updated_at,member_updated_at) VALUES(?,?,?,'benchmark-only',?,?,?,?)");
  const session = raw.prepare('INSERT INTO sessions VALUES(?,?,?)');
  const dates = [now(),plus(3600000)];
  const tokenFor = async (id) => {
    const token = randomBytes(32).toString('hex');
    session.run(await digest(token),id,dates[1]);
    return 'bar_session=' + token;
  };
  raw.exec('BEGIN');
  account.run('load-admin','Benchmark Administrator','admin@example.test','superadmin',...Array(3).fill(dates[0]));
  const office = await tokenFor('load-admin');
  for (let i=0;i<total;i++) {
    account.run('load-' + i,'Benchmark member ' + i,`member-${i}@example.test`,'advocate',...Array(3).fill(dates[0]));
    if (i < Math.max(...clients)) cookies.push(await tokenFor('load-' + i));
  }
  raw.exec('COMMIT');
  raw.close();

  server = spawn(process.execPath,['scripts/local.mjs','--port','0','--host','127.0.0.1'],{
    env:{...process.env,PORT:'',HOST:'',PORTAL_MODE:'preview',PORTAL_ORIGIN:'',PORTAL_OPEN_BROWSER:'0',
      PORTAL_DATA_DIR:directory,PORTAL_DB:filename},stdio:['ignore','pipe','inherit']
  });
  const lines = createInterface({input:server.stdout});
  const address = await new Promise((resolve,reject) => {
    server.once('error',reject);
    server.once('exit',(code) => reject(new Error('Load test server exited with code ' + code)));
    lines.on('line',(line) => {
      const local = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (local) resolve(local);
    });
  });
  const request = async (path,cookie,message) => {
    const start = performance.now();
    try {
      const headers = {Cookie:cookie};
      if (message) Object.assign(headers,{Origin:address,'Content-Type':'application/json'});
      const response = await fetch(address + path,{headers,signal:AbortSignal.timeout(10000),
        ...(message ? {method:'POST',body:JSON.stringify({message})} : {})});
      await response.arrayBuffer();
      return {ms:performance.now() - start,status:response.status};
    } catch {
      return {ms:performance.now() - start,status:0};
    }
  };
  const warmup = await request('/api/admin/accounts',office);
  if (warmup.status !== 200) throw new Error('Warmup failed with status ' + warmup.status);
  console.log(`Seeded ${total} synthetic member accounts. Mixed HTTP workload, four bursts per level.`);
  for (const concurrency of clients) {
    const start = performance.now();
    const samples = [];
    for (let burst=0;burst<4;burst++) {
      samples.push(...await Promise.all(cookies.slice(0,concurrency).map((cookie,i) => {
        if (i % 20 === 0) return request('/api/admin/accounts',office);
        if (i % 20 === 1) return request('/api/admin/chat',office);
        if (i % 5 === 0) return request('/api/chat',cookie,'Benchmark message');
        return request('/api/chat',cookie);
      })));
    }
    const durations = samples.map(({ms}) => ms).sort((a,b) => a-b);
    const errors = samples.filter(({status}) => status !== 200);
    console.log(JSON.stringify({concurrency,requests:samples.length,errors:errors.length,
      p95Ms:Math.round(durations[Math.ceil(samples.length * .95) - 1]),
      requestsPerSecond:Math.round(samples.length * 1000 / (performance.now() - start))}));
    if (errors.length) process.exitCode = 1;
  }
} finally {
  if (server?.pid && server.exitCode === null && server.signalCode === null) {
    const stopped = once(server,'exit');
    server.kill();
    await stopped;
  }
  await rm(directory,{recursive:true,force:true});
}
