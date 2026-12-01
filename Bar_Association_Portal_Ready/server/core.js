export const now = () => new Date().toISOString();
export const today = () => new Date(Date.now() + 19800000).toISOString().slice(0,10);
export const id = () => crypto.randomUUID();
export const enc = new TextEncoder();
export const dec = new TextDecoder();
export const plus = (ms) => new Date(Date.now() + ms).toISOString();
export const hex = (bytes) => Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2,'0')).join('');
export const randomHex = (length) => hex(crypto.getRandomValues(new Uint8Array(length)));
export const reference = (prefix) => `${prefix}-${new Date().getUTCFullYear()}-${randomHex(5).toUpperCase()}`;
export const isPreview = (env) => env.PORTAL_MODE !== 'production';
export const allPermissions = ['applications','members','content','publish','grievances','appointments','documents','payments','reports','settings','audit'];
const defaultPermissions = {
  president:['applications','documents','reports'], secretary:['applications','members','content','publish','grievances','appointments','documents','payments','reports'],
  staff:['applications','members','content','grievances','appointments']
};
export const documentKinds = ['Membership certificate','Renewal certificate','No-dues certificate','Identity card','Official letter'];
export const providerEnabled = (env) => Boolean(!isPreview(env) && env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET);
export const productionReady = (env) => isPreview(env) || (typeof env.PORTAL_ENCRYPTION_KEY === 'string' && /^[a-f0-9]{64}$/i.test(env.PORTAL_ENCRYPTION_KEY));
export const settingsKeys = ['name','court','introduction','address','hours','phone','email','map_url','logo_url','welcome_title','welcome_label','welcome_body','footer_text','signatory','document_footer','membership_fee','renewal_fee','registration_fields','notification_submission','notification_review','notification_grievance','notification_payment'];

export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function expect(condition,status,message) {
  if (!condition) throw new Problem(status,message);
}
export function clean(data,key,max = 200,required = false) {
  const raw = data instanceof FormData ? data.get(key) : data?.[key];
  const value = typeof raw === 'string' ? raw.trim().replaceAll('\0','') : '';
  expect(!required || value.length > 0,422,`Enter ${key.replaceAll('_',' ')}.`);
  expect(value.length <= max,422,`${key.replaceAll('_',' ')} can contain at most ${max} characters.`);
  return value;
}
export const valueOf = (data,key) => data instanceof FormData ? data.get(key) : data?.[key];
export const checked = (data,key) => ['on','true',true,1,'1'].includes(valueOf(data,key));
export function choice(value, options) {
  expect(options.includes(value),422,'Choose a supported option.');
  return value;
}
export function dateOnly(value) {
  if (!value) return null;
  const parsed = new Date(value + 'T00:00:00Z');
  expect(/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(+parsed) && parsed.toISOString().slice(0,10) === value,422,'Enter a valid calendar date.');
  return value;
}
export function httpsUrl(value) {
  if (!value) return '';
  let parsed;
  try { parsed = new URL(value); } catch { throw new Problem(422,'Enter a valid HTTPS URL.'); }
  expect(parsed.protocol === 'https:' && !parsed.username && !parsed.password,422,'Enter a valid HTTPS URL.');
  return parsed.href;
}
export function emailOf(data) {
  const email = clean(data,'email',254,true).toLowerCase();
  expect(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !/[<>]/.test(email),422,'Enter a valid email address.');
  return email;
}
export function phoneOf(data) {
  const phone = clean(data,'phone',22,true).replace(/[ ()-]/g,'');
  expect(/^\+?[0-9]{10,15}$/.test(phone),422,'Enter a valid mobile number.');
  return phone;
}
export async function dataOf(request, max = 16384) {
  const body = request.body?.getReader();
  expect(body,400,'Request body is missing.');
  const chunks = [];
  let length = 0;
  while (true) {
    const {done,value} = await body.read();
    if (done) break;
    length += value.byteLength;
    if (length > max) { await body.cancel(); throw new Problem(413,'The submission or file is too large.'); }
    chunks.push(value);
  }
  const buffer = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { buffer.set(chunk,offset); offset += chunk.byteLength; }
  const type = request.headers.get('content-type') || '';
  try {
    if (type.startsWith('multipart/form-data')) return await new Response(buffer,{headers:{'content-type':type}}).formData();
    if (type.startsWith('application/json')) {
      const result = JSON.parse(dec.decode(buffer));
      expect(result && !Array.isArray(result) && typeof result === 'object',400,'Use a JSON object.');
      return result;
    }
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(400,'The submitted form could not be read.');
  }
  throw new Problem(415,'Unsupported request format.');
}
export const FormLimit = 3200000;
export function db(env) {
  expect(env.DB,503,'Database configuration is pending.');
  const prepare = (sql,values = []) => env.DB.prepare(sql).bind(...values);
  return {
    prepare,
    async all(sql,...values) { return (await prepare(sql,values).all()).results || []; },
    first(sql,...values) { return prepare(sql,values).first(); },
    run(sql,...values) { return prepare(sql,values).run(); },
    batch(queries) { return env.DB.batch(queries.map(([sql,...values]) => prepare(sql,values))); }
  };
}
export async function digest(text) { return hex(await crypto.subtle.digest('SHA-256',enc.encode(text))); }
export async function hmac(key,value,hash = 'SHA-256') {
  const imported = await crypto.subtle.importKey('raw',key,{name:'HMAC',hash},false,['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC',imported,value));
}
export function constantEqual(left,right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
  let diff = 0;
  for (let offset = 0; offset < left.length; offset++) diff |= left.charCodeAt(offset) ^ right.charCodeAt(offset);
  return diff === 0;
}
function asBytes(value) {
  return new Uint8Array(value.match(/.{2}/g)?.map((byte) => parseInt(byte,16)) || []);
}
export async function passwordHash(password, env, salt = randomHex(16)) {
  const key = await crypto.subtle.importKey('raw',enc.encode(password + (env.PORTAL_PASSWORD_PEPPER || '')),'PBKDF2',false,['deriveBits']);
  const hash = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:asBytes(salt),iterations:100000},key,256);
  return `pbkdf2:${salt}:${hex(hash)}`;
}
export function passwordOf(data) {
  const password = valueOf(data,'password');
  expect(typeof password === 'string' && password.length >= 12 && password.length <= 128,422,'Use a password with 12–128 characters.');
  return password;
}
export async function seal(text,env,scope) {
  if (!env.PORTAL_ENCRYPTION_KEY) return text;
  const {iv,cipher} = await encrypt(enc.encode(text),env,scope);
  return 'enc1:' + hex(iv) + ':' + hex(cipher);
}
export async function unseal(text,env,scope) {
  if (!text?.startsWith('enc1:')) return text;
  const [,iv,bytes] = text.split(':');
  return dec.decode(await decrypt(asBytes(bytes),asBytes(iv),env,scope));
}
async function encryptionKey(env,operation) {
  return crypto.subtle.importKey('raw',asBytes(env.PORTAL_ENCRYPTION_KEY),'AES-GCM',false,[operation]);
}
async function encrypt(bytes,env,scope) {
  const key = await encryptionKey(env,'encrypt');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(scope)},key,bytes);
  return {iv,cipher};
}
export async function decrypt(bytes,iv,env,scope) {
  return crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode(scope)},await encryptionKey(env,'decrypt'),bytes);
}
export function bytesFromHex(value) { return asBytes(value); }

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function otpKey() {
  const bits = Array.from(crypto.getRandomValues(new Uint8Array(20)), (n) => n.toString(2).padStart(8,'0')).join('');
  return bits.match(/.{5}/g).map((chunk) => alphabet[parseInt(chunk,2)]).join('');
}
export async function totp(seed,interval) {
  const binary = Array.from(seed, (char) => alphabet.indexOf(char).toString(2).padStart(5,'0')).join('');
  const key = new Uint8Array(binary.match(/.{8}/g).map((chunk) => parseInt(chunk,2)));
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setBigUint64(0,BigInt(interval));
  const signed = await hmac(key,msg,'SHA-1');
  const offset = signed.at(-1) & 15;
  const n = new DataView(signed.buffer).getUint32(offset) & 0x7fffffff;
  return String(n % 1000000).padStart(6,'0');
}
export async function userView(database,user) {
  const {id,name,email,phone,role,email_verified,phone_verified} = user;
  const perms = role === 'superadmin' ? allPermissions : role === 'advocate' ? [] : (await database.all('SELECT permission FROM role_permissions WHERE role=?',role)).map((x) => x.permission);
  return {id,name,email,phone,role,email_verified,phone_verified,permissions:perms};
}
export function authorized(user,permission) {
  return user?.role === 'superadmin' || user?.permissions.includes(permission);
}
export function requireUser(user) { expect(user,401,'Sign in to continue.'); return user; }
export function requireAdvocate(user) { expect(requireUser(user).role === 'advocate',403,'An advocate account is required.'); }
export function requireStaff(user,permission) {
  expect(requireUser(user).role !== 'advocate' && (!permission || authorized(user,permission)),403,'This account does not have permission for this action.');
}
export const audit = (actor,action,target) => ['INSERT INTO audit(id,actor_id,action,target,created_at) VALUES(?,?,?,?,?)',id(),actor?.id || null,action,target || '',now()];
export const notification = (uid,title,body) => ['INSERT INTO notifications(id,user_id,title,body,created_at) VALUES(?,?,?,?,?)',id(),uid,title,body,now()];
export async function getSettings(database) {
  return Object.fromEntries((await database.all('SELECT key,value FROM settings')).map((x) => [x.key,x.value]));
}
export const settingCommand = (key,value) => ['INSERT INTO settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at',key,value,now()];
export async function delivery(env,channel,target,title,message) {
  if (isPreview(env)) return false;
  if (channel === 'email' && env.MAIL_API_TOKEN && env.MAIL_FROM) {
    const response = await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer ' + env.MAIL_API_TOKEN,'Content-Type':'application/json'},
      body:JSON.stringify({from:env.MAIL_FROM,to:[target],subject:title,text:message})});
    expect(response.ok,502,'The email service could not deliver the message.');
    return true;
  }
  if (channel === 'phone' && env.SMS_PROVIDER_URL && env.SMS_PROVIDER_TOKEN) {
    const response = await fetch(httpsUrl(env.SMS_PROVIDER_URL),{method:'POST',headers:{Authorization:'Bearer ' + env.SMS_PROVIDER_TOKEN,'Content-Type':'application/json'},
      body:JSON.stringify({to:target,template:title,message})});
    expect(response.ok,502,'The SMS service could not deliver the message.');
    return true;
  }
  return false;
}
export function sendNotice(env,ctx,user,title,message) {
  if (isPreview(env) || !ctx?.waitUntil) return;
  ctx.waitUntil(Promise.allSettled([
    user?.email_verified ? delivery(env,'email',user.email,title,message) : false,
    user?.phone_verified ? delivery(env,'phone',user.phone,title,message) : false
  ]));
}

export async function stageFile(env,data,actor,parentType,parentId,imagesOnly = false,pdfOnly = false) {
  const file = valueOf(data,'file');
  if (!file || typeof file === 'string' || !file.size) return null;
  expect(file.size <= 3000000,413,'The file must be at most 3 MB.');
  expect(env.BUCKET,503,'Document storage is unavailable.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const magic = hex(bytes.subarray(0,8));
  const type = magic.startsWith('255044462d') ? 'application/pdf' : magic === '89504e470d0a1a0a' ? 'image/png' : magic.startsWith('ffd8ff') ? 'image/jpeg' : '';
  expect(type && type === file.type && (!imagesOnly || type.startsWith('image/')) && (!pdfOnly || type === 'application/pdf'),422,'Select a supported PDF, PNG or JPEG file with the correct extension.');
  const fileId = id();
  const safeName = file.name.replace(/[^A-Za-z0-9 ._-]/g,'_').slice(-120) || 'attachment';
  const payload = env.PORTAL_ENCRYPTION_KEY ? await encrypt(bytes,env,fileId) : null;
  await env.BUCKET.put(fileId,payload?.cipher || bytes,{customMetadata:payload ? {iv:hex(payload.iv)} : {}});
  return {id:fileId, command:['INSERT INTO files(id,owner_id,parent_type,parent_id,name,mime,size,created_at) VALUES(?,?,?,?,?,?,?,?)',
    fileId,actor.id,parentType,parentId,safeName,type,file.size,now()]};
}

export async function withFile(env, file, work) {
  try { return await work(); }
  catch (error) {
    if (file) await env.BUCKET.delete(file.id).catch(() => {});
    throw error;
  }
}

export function contentCommand(entry) {
  return ['INSERT INTO content(id,type,title,category,subtitle,body,event_date,published_at,status,url,file_id,attendance,version,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET type=excluded.type,title=excluded.title,category=excluded.category,subtitle=excluded.subtitle,body=excluded.body,event_date=excluded.event_date,published_at=excluded.published_at,status=excluded.status,url=excluded.url,file_id=excluded.file_id,attendance=excluded.attendance,version=excluded.version,updated_at=excluded.updated_at',
    entry.id,entry.type,entry.title,entry.category || '',entry.subtitle || '',entry.body || '',entry.event_date || null,entry.published_at || null,entry.status,entry.url || '',entry.file_id || null,entry.attendance || '',entry.version || 1,entry.created_at || now(),now()];
}
export const contentHistory = (entry) => ['INSERT INTO content_history(content_id,version,title,status,snapshot,created_at) VALUES(?,?,?,?,?,?)',entry.id,entry.version || 1,entry.title,entry.status,JSON.stringify(entry),now()];
function bulkInserts(commands) {
  const inserts = new Map();
  const others = [];
  for (const [sql,...parameters] of commands) {
    const match = sql.match(/^(INSERT (?:OR IGNORE )?INTO [^(]+\([^)]+\) VALUES)(\([?,]+\))$/);
    if (!match || !parameters.length) { others.push([sql,...parameters]); continue; }
    const rows = inserts.get(sql) || [];
    rows.push(parameters);
    inserts.set(sql,rows);
  }
  const result = [];
  for (const [sql,rows] of inserts) {
    const [,prefix,values] = sql.match(/^(.* VALUES)(\([?,]+\))$/);
    const step = Math.floor(90 / rows[0].length);
    for (let offset = 0; offset < rows.length; offset += step) {
      const group = rows.slice(offset,offset + step);
      result.push([prefix + group.map(() => values).join(','),...group.flat()]);
    }
  }
  return [...result,...others];
}

export async function provision(database,env) {
  if (await database.first("SELECT key FROM settings WHERE key='_initialized'")) return;
  const settings = isPreview(env) ? {
    name:'District Court Bar Association', court:'District Court', hours:'Office hours: Mon–Fri, 10:00 AM–5:00 PM',
    address:'District Court Complex, Bar Association Office (sample location)',
    introduction:'The association supports advocates through membership services, office resources, and professional development.',
    welcome_title:'District Court Bar Association', welcome_label:'Welcome to the Bar Association',
    welcome_body:'Access association notices, advocate services and essential office resources in one place.',
    registration_fields:'enrollment_date'
  } : {name:'District Court Bar Association'};
  const records = [
    ['notice','Membership renewal window now open','Announcement','Members can submit a renewal application from the Advocate Portal. This sample announcement illustrates the renewal process.',-1],
    ['notice','Executive Committee meeting agenda','Meeting','The draft agenda covers membership reviews, notice publications, and upcoming professional development sessions.',-4],
    ['notice','Updated forms for membership services','Circular','Updated membership and renewal form examples are available under Downloads.',-8],
    ['notice','Office hours during the recess','Office Notice','Please check the published office timings before planning a visit.',-13],
    ['event','Continuing legal education workshop','Workshop','A sample session on professional practice and court procedure.',12,'Association Hall'],
    ['meeting','Executive Committee meeting','Meeting','Members will review pending applications and upcoming events.',7,'Meeting Room'],
    ['event','New member orientation','Orientation','An introduction to association services and member resources.',19,'Association Hall'],
    ['download','Membership application form','Membership','Sample form for review. You can also start an online application from the Advocate Portal.'],
    ['download','Membership renewal form','Renewal','Sample checklist and form for renewing association membership.'],
    ['download','Grievance submission guide','Office services','How to file and track an office grievance through the Advocate Portal.'],
    ['download','Certificate application guide','Documents','Review sample requirements before requesting a no-dues certificate or identity card.'],
    ['officer','President / Chairman','Executive Committee','The approved holder and term will appear here after the office publishes them.'],
    ['officer','General Secretary','Executive Committee','The approved holder and profile will appear here after office review.'],
    ['officer','Treasurer','Executive Committee','The approved holder and designation will appear here after office review.'],
    ['committee','Membership Committee','Membership services','Review membership applications and maintain membership records within delegated authority.'],
    ['committee','Professional Development Committee','Member services','Coordinate approved training, seminars and workshops for members.'],
    ['about','History and objectives','','The office may publish an approved institutional history here. The association supports its members through administrative services, professional development and meetings.'],
    ['about','Functions and scope','','This preview covers association membership and office services. Statutory enrollment is handled by the relevant Bar Council.'],
    ['about','Rules and structure','','Approved rules, committee responsibilities, and office designations will be published after review.'],
    ['faq','How do I apply for membership?','','Contact the Association office. A Super Administrator can register your member account and issue your user ID.'],
    ['faq','Is association membership the same as Bar Council enrollment?','','Association membership and statutory enrollment are separate. The relevant Bar Council administers statutory enrollment.'],
    ['faq','How do I submit a grievance?','','Sign in as an advocate and open Grievances. Updates remain on your account dashboard.'],
    ['faq','How do I verify a portal document?','','Scan its QR code or enter the printed verification code on the document verification page.'],
    ['faq','How do payments and receipts work?','','Once the approved gateway is active, submit eligible fees from Payments. A receipt is available after gateway confirmation.'],
    ['link','eCourts Services','','',null,'','https://services.ecourts.gov.in/'],
    ['link','Bar Council of India','','',null,'','https://www.barcouncilofindia.org/']
  ];
  const policies = {
    'Privacy Policy':'The preview uses sample information. Before public launch, the association must publish its approved policy covering data collection, access requests, retention and contact details.',
    'Terms and Conditions':'This evaluation environment illustrates association services. Terms for official use require institutional approval.',
    'Copyright Policy':'Use of published documents and images is subject to the rights and permissions supplied by the association.',
    'Website Security Policy':'The association must approve access, security monitoring, incident response and credential policies before institutional use.',
    'Content Management Policy':'Authorized publishers review office records before publication. Version history records CMS changes.',
    'Website Monitoring Policy':'The office must assign responsibility for uptime, error and security monitoring.',
    'Content Archival Policy':'The office can archive notices and maintains content versions. Publish the approved records-retention schedule before launch.',
    'Accessibility Statement':'The preview uses semantic navigation, labelled forms, print layouts and display controls. Formal acceptance testing and an accessibility contact are pending.',
    'Hyperlinking Policy':'External links support visitors who need related services and remain subject to the linked site’s policies.',
    'Contingency Management Plan':'The technical administrator should establish approved recovery targets, backups, and communications for service interruptions.'
  };
  const statements = Object.entries(defaultPermissions).flatMap(([role,keys]) => keys.map((key) => ['INSERT OR IGNORE INTO role_permissions(role,permission) VALUES(?,?)',role,key]));
  if (isPreview(env)) {
    for (const [title,body] of Object.entries(policies)) records.push(['policy',title,'',body]);
    for (const [type,title,category,body,days,subtitle,url] of records) {
      const date = typeof days === 'number' ? plus(days * 86400000).slice(0,10) : null;
      const entry = {id:'sample-' + type + '-' + randomHex(3),type,title,category,body,event_date:date,subtitle,url,status:'published',published_at:now()};
      const first = contentCommand(entry);
      first[0] = first[0].split(' ON CONFLICT')[0];
      statements.push(first,contentHistory(entry));
    }
    const adminId = 'preview-office-admin';
    statements.push(['INSERT INTO users(id,name,email,password,role,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',adminId,'Preview Office','office@preview.invalid','disabled','superadmin',now(),now()]);
    for (const [i,name] of ['Sample Advocate A','Sample Advocate B','Sample Advocate C'].entries()) {
      const uid = 'preview-member-' + (i + 1);
      statements.push(['INSERT INTO users(id,name,email,password,role,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',uid,name,`member${i + 1}@preview.invalid`,'disabled','advocate',now(),now()]);
      statements.push(['INSERT INTO advocates(user_id,enrollment,category,is_public,updated_at) VALUES(?,?,?,?,?)',uid,`DEMO-ENR-${104+i}`,i === 1 ? 'Senior' : 'General',i < 2 ? 1 : 0,now()]);
      if (i < 2) statements.push(['INSERT INTO memberships(user_id,number,status,expiry,created_at,updated_at) VALUES(?,?,?,?,?,?)',uid,`DEMO-MEM-${104+i}`,'active',plus(240 * 86400000).slice(0,10),now(),now()]);
      const data = await seal(JSON.stringify({enrollment:`DEMO-ENR-${104+i}`,state_bar:'Sample State Bar Council',court:'Sample District Court',note:'Example record for workflow evaluation.'}),env,`preview-app-${i}`);
      statements.push(['INSERT INTO applications(id,user_id,reference,kind,status,data,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',
        `preview-app-${i}`,uid,`DEMO-APP-00${i + 1}`,i === 1 ? 'Membership renewal' : 'New membership',['Approved','Under review','Submitted'][i],data,now(),now()]);
    }
    const complaint = await seal('Sample request about access to the latest membership form.',env,'preview-grievance');
    statements.push(['INSERT INTO grievances(id,user_id,reference,category,description,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)','preview-grievance','preview-member-1','DEMO-GRV-001','Documents',complaint,'Submitted',now(),now()]);
    statements.push(audit({id:adminId},'Sample records initialized','Preview'));
  }
  try {
    await database.batch([['INSERT INTO settings(key,value,updated_at) VALUES(?,?,?)','_initialized',isPreview(env) ? 'preview' : 'production',now()],
      ...Object.entries(settings).map(([key,value]) => settingCommand(key,value)),...bulkInserts(statements)]);
  } catch (error) {
    if (!(await database.first("SELECT key FROM settings WHERE key='_initialized'"))) throw error;
  }
}
