import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../',import.meta.url));
const files = [
  ['/', 'index.html', 'text/html; charset=utf-8'],
  ['/assets/style.css', 'style.css', 'text/css; charset=utf-8'],
  ['/assets/app.js', 'app.js', 'text/javascript; charset=utf-8'],
  ['/assets/patna-high-court.jpg', 'patna-high-court.jpg', 'image/jpeg']
];
const assets = await Promise.all(files.map(async ([url,file,type]) => {
  const contents = await readFile(root + 'public/' + file);
  const body = file.endsWith('.jpg') ? `Uint8Array.from(atob(${JSON.stringify(contents.toString('base64'))}), (c) => c.charCodeAt(0))` : JSON.stringify(contents.toString('utf8'));
  return `[${JSON.stringify(url)}, {type:${JSON.stringify(type)}, body:${body}}]`;
}));
const modules = ['qr','core','members','auth','formats','workflows','office','payments','index'];
const source = await Promise.all(modules.map(async (name) => (await readFile(root + 'server/' + name + '.js','utf8'))
  .replace(/^import .* from '\.\/[^']+';\n/gm,'').replace(/^export \{.*\};\n/gm,'').replace(/^export (?=(?:async )?(?:function|const|class) )/gm,'')));
await mkdir(root + 'dist/server',{recursive:true});
const license = await readFile(root + 'server/QR-LICENSE.txt','utf8');
await writeFile(root + 'dist/server/index.js',`/* ${license} */\n` + source.join('\n') + '\nexport default createSite(new Map([' + assets.join(',\n') + ']));\n');
