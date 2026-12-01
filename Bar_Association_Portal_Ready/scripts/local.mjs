import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { openBucket, openDatabase } from './local-db.mjs';
import { createSite } from '../server/index.js';

const root = resolve(process.env.PORTAL_DATA_DIR || '.data');
const database = openDatabase(process.env.PORTAL_DB || root + '/portal.sqlite');
const assets = new Map();
for (const [publicPath,file,type] of [['/','index.html','text/html; charset=utf-8'],['/assets/style.css','style.css','text/css; charset=utf-8'],
  ['/assets/app.js','app.js','text/javascript; charset=utf-8'],['/assets/patna-high-court.jpg','patna-high-court.jpg','image/jpeg']]) {
  assets.set(publicPath,{type,body:await readFile(new URL('../public/' + file,import.meta.url))});
}
const site = createSite(assets);
const env = { ...process.env, DB:database, BUCKET:openBucket(root + '/uploads') };
if (env.PORTAL_MODE === 'production' && !/^https:\/\/[^/]+$/.test(env.PORTAL_ORIGIN || '')) {
  throw new Error('Set PORTAL_ORIGIN to the HTTPS production origin before launching.');
}
const cssPort = process.argv.indexOf('--port');
const port = Number(process.env.PORT || process.env.npm_config_port || (cssPort >= 0 ? process.argv[cssPort + 1] : '') || 3000);
const hostIndex = process.argv.indexOf('--host');
const host = process.env.HOST || (hostIndex >= 0 && process.argv[hostIndex + 1] && !process.argv[hostIndex + 1].startsWith('--') ? process.argv[hostIndex + 1] : '127.0.0.1');
const server = createServer(async (incoming,outgoing) => {
  try {
    if (env.PORTAL_MODE === 'production' && incoming.headers['x-forwarded-proto'] !== 'https') {
      outgoing.writeHead(400);
      outgoing.end('HTTPS is required.');
      return;
    }
    const headers = new Headers(incoming.headers);
    headers.delete('cf-connecting-ip');
    const fromProxy = env.PORTAL_TRUST_PROXY === '1' ? headers.get('x-real-ip') : null;
    headers.set('x-portal-ip',fromProxy || incoming.socket.remoteAddress || 'local');
    const method = incoming.method;
    const uri = (env.PORTAL_ORIGIN || `http://${incoming.headers.host || '127.0.0.1:' + port}`) + incoming.url;
    const result = await site.fetch(new Request(uri,{method,headers,
      body:['GET','HEAD'].includes(method) ? undefined : Readable.toWeb(incoming),duplex:'half'}),env,
    {waitUntil(promise) { void promise.catch(() => {}); }});
    outgoing.writeHead(result.status,Object.fromEntries(result.headers.entries()));
    if (result.body) Readable.fromWeb(result.body).pipe(outgoing);
    else outgoing.end();
  } catch (error) {
    console.error(error.message);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end('The service could not complete the request.');
  }
});
server.listen(port,host,() => {
  const address = `http://${host}:${server.address().port}`;
  console.log('Bar Association Portal listening at ' + address);
  if (process.platform === 'win32' && process.env.PORTAL_OPEN_BROWSER === '1' && host === '127.0.0.1') {
    const browser = spawn('explorer.exe', [address], {detached:true,stdio:'ignore'});
    browser.on('error', () => console.log('Open the address above in your browser.'));
    browser.unref();
  }
});
