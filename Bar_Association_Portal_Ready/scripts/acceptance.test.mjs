import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createSite } from '../server/index.js';
import { openDatabase } from './local-db.mjs';
import { db, totp } from '../server/core.js';

import { staffAccount } from '../server/auth.js';
import { appointment, submitApplication, submitGrievance } from '../server/workflows.js';

const origin = 'https://portal.test';
const base = '/api/';
const assets = new Map([['/',{type:'text/html',body:await readFile(new URL('../public/index.html',import.meta.url))}]]);
function context(production = false) {
  const files = new Map();
  const database = openDatabase(':memory:');
  const env = {TEST_PREVIEW_RECOVERY:true,DB:database,BUCKET:{
    async put(id,bytes,options) {
      const array = new Uint8Array(bytes);
      files.set(id,{customMetadata:options?.customMetadata,arrayBuffer:async () => array.buffer.slice(array.byteOffset,array.byteOffset+array.byteLength)});
    },
    async get(id) { return files.get(id); },
    async delete(id) { files.delete(id); }
  },...(production ? {PORTAL_MODE:'production',PORTAL_ORIGIN:origin,PORTAL_ENCRYPTION_KEY:'7a'.repeat(32),PORTAL_BOOTSTRAP_TOKEN:'test-bootstrap-token-only-for-automated-execution'} : {})};
  const site = createSite(assets);
  async function request(path,data,session,headers = {}) {
    const options = {method:data === undefined ? 'GET' : 'POST',headers:{Origin:origin,...session ? {Cookie:session} : {},...headers}};
    if (data !== undefined) {
      if (data instanceof FormData) options.body = data;
      else { options.headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(data); }
    }
    const response = await site.fetch(new Request(origin + (path === '/' ? '/' : base + path),options),env);
    const result = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
    return {status:response.status,body:result,headers:response.headers,session:response.headers.get('set-cookie')?.split(';')[0],response};
  }
  async function login(name = 'Applicant A', officeSession) {
    const details = {name,email:name.toLowerCase().replaceAll(' ','') + '@example.test',phone:'9000000051',password:'Test-only-passphrase-7473'};
    const office = officeSession ? {session:officeSession} : await admin();
    const created = await request('admin/accounts',details,office.session);
    assert.equal(created.status,200,JSON.stringify(created.body));
    const result = await request('auth/login',{login:created.body.id,password:details.password});
    assert.equal(result.status,200,JSON.stringify(result.body));
    assert.equal(result.body.user.role,'advocate');
    assert.match(result.headers.get('set-cookie'),/HttpOnly; SameSite=Lax; .*Secure/);
    return result;
  }
  let officeLogin;
  function admin() { return officeLogin ||= createAdmin(); }
  async function createAdmin() {
    await request('public');
    const account = await staffAccount({batch: async (commands) => env.DB.batch(commands.map(([sql,...args]) => env.DB.prepare(sql).bind(...args)))},env,null,
      {name:'Test Office',email:'test-office@example.test',password:'Test-only-office-passphrase-27',role:'superadmin'});
    const otp = await totp(account.authenticator_key,Math.floor(Date.now()/30000));
    const result = await request('auth/login',{office:true,email:'test-office@example.test',password:'Test-only-office-passphrase-27',otp});
    assert.equal(result.status,200,JSON.stringify(result.body));
    return result;
  }
  return {request,login,admin,env,files};
}

test('public website, notice PDF, sample data and directory data exposure',async () => {
  const {request} = context();
  assert.equal((await request('/')).status,200);
  const publication = await request('public');
  assert.equal(publication.body.preview,true);
  assert.ok(publication.body.entries.filter((x) => x.type === 'notice').length > 2);
  const notice = publication.body.entries.find((x) => x.type === 'notice');
  const pdf = await request('public/notice/' + notice.id + '.pdf');
  assert.match(await pdf.response.text(),/^%PDF/);
  const directory = await request('directory?q=DEMO-ENR-104');
  assert.equal(directory.body.members.length,1);
  assert.deepEqual(Object.keys(directory.body.members[0]).sort(),['category','enrollment','id','membership','name']);
  assert.equal((await request('admin')).status,401);
  assert.equal((await request('enquiries',{name:'Sample person',email:'sample@example.test',subject:'Hours',message:'An enquiry.'},null,{Origin:'https://other.test'})).status,403);
});

test('existing application records remain available to authorized office users',async () => {
  const {request,login,admin,env} = context();
  const advocate = await login();
  const office = await admin();
  const form = new FormData();
  form.set('kind','New membership');
  form.set('enrollment','SAMPLE-BR-5551');
  form.set('state_bar','Sample Bar');
  form.set('court','Sample Court');
  form.set('file',new File(['%PDF-1.4\nFile sample'],'sample.pdf',{type:'application/pdf'}));
  assert.equal((await request('applications',form,advocate.session)).status,403);
  const item = await submitApplication(db(env),env,undefined,advocate.body.user,form);
  assert.equal((await request('applications/' + item.id,undefined,advocate.session)).status,403);
  const officeView = (await request('applications/' + item.id,undefined,office.session)).body;
  const filePath = 'files/' + officeView.files[0].id;
  assert.equal((await request(filePath,undefined,advocate.session)).status,404);
  assert.equal((await request(filePath,undefined,office.session)).status,200);
  const approval = await request('admin/applications/' + item.id + '/review',
    {status:'Approved',verification:'Verified',is_public:true,expiry:'2028-11-27'},office.session);
  assert.equal(approval.status,200,JSON.stringify(approval.body));
  const dashboard = (await request('admin',undefined,office.session)).body;
  const doc = dashboard.documents[0];
  const pdfPath = 'certificates/' + doc.id + '.pdf';
  const docPdf = await request(pdfPath,undefined,office.session);
  assert.equal(docPdf.status,200,JSON.stringify(docPdf.body));
  assert.match(await docPdf.response.text(),new RegExp(doc.token));
  assert.equal((await request('verify',{reference:doc.token})).body.status,'valid');
  assert.equal((await request(pdfPath,undefined,advocate.session)).status,403);
  assert.equal((await request('admin/documents/' + doc.id + '/revoke',{reason:'Sample revocation'},office.session)).status,200);
  assert.equal((await request('verify',{reference:doc.token})).body.status,'revoked');
  assert.ok(dashboard.stats.approved_applications >= 2);
});

test('office staff can administer existing grievances and appointments',async () => {
  const {request,login,admin,env} = context();
  const advocate = await login();
  const office = await admin();
  const complaint = await submitGrievance(db(env),env,undefined,advocate.body.user,{category:'Membership',description:'Sample records complaint.'});
  assert.equal((await request('grievances/' + complaint.id)).status,401);
  assert.equal((await request('grievances/' + complaint.id,undefined,advocate.session)).status,403);
  assert.equal((await request('admin/grievances/' + complaint.id + '/review',
    {status:'Awaiting information',message:'Please provide details.',internal:'Confidential note'},office.session)).status,200);
  const officeView = await request('grievances/' + complaint.id,undefined,office.session);
  assert.ok(officeView.body.history.some((event) => event.message === 'Confidential note'));
  await appointment(db(env),advocate.body.user,{requested_date:'2090-01-01',purpose:'Sample appointment'});
  const staffData = (await request('admin',undefined,office.session)).body;
  assert.equal((await request('admin/appointments/' + staffData.appointments[0].id + '/review',{status:'Confirmed'},office.session)).status,200);
});

test('draft and publishing, uploaded assets, history, reports, role permissions and MFA',async () => {
  const {request,admin} = context();
  const office = await admin();
  const draft = new FormData();
  for (const [key,value] of Object.entries({type:'notice',title:'Acceptance notice',category:'Meeting',status:'draft',body:'Sample notice body.'})) draft.set(key,value);
  draft.set('file',new File(['%PDF-1.4\nDraft sample'],'draft.pdf',{type:'application/pdf'}));
  assert.equal((await request('admin/content',draft,office.session)).status,200);
  const entry = (await request('admin',undefined,office.session)).body.content.find((x) => x.title === 'Acceptance notice');
  assert.equal((await request('files/' + entry.file_id)).status,404);
  assert.equal((await request('admin/content',{id:entry.id,type:entry.type,status:'published',title:entry.title,body:entry.body},office.session)).status,200);
  assert.equal((await request('files/' + entry.file_id)).status,200);
  assert.equal((await request('admin/content/' + entry.id + '/history',undefined,office.session)).body.rows.length,2);
  for (const format of ['pdf','csv','xlsx']) assert.equal((await request('admin/reports/notices.' + format,undefined,office.session)).status,200);
  const newStaff = await request('admin/staff',{name:'Sample staff',email:'secretary@example.test',password:'Test-only-passphrase-5371',role:'staff'},office.session);
  assert.equal(newStaff.status,200);
  const staff = {email:'secretary@example.test',password:'Test-only-passphrase-5371',office:true};
  assert.equal((await request('auth/login',staff)).status,401);
  const otp = await totp(newStaff.body.authenticator_key,Math.floor(Date.now()/30000));
  const signed = await request('auth/login',{...staff,otp});
  assert.equal(signed.status,200);
  assert.equal((await request('auth/login',{...staff,otp})).status,401);
  assert.equal((await request('admin/settings',{name:'Unauthorized'},signed.session)).status,403);
  assert.equal((await request('admin/content',{id:entry.id,type:'notice',status:'unpublished',title:entry.title},signed.session)).status,403);
  const listing = (await request('public')).body.entries;
  assert.ok(listing.some((x) => x.title === entry.title));
});

test('password reset, invalid uploads and sign-out',async () => {
  const {request,login} = context();
  const advocate = await login();
  const wrong = new FormData();
  wrong.set('file',new File(['unsupported'],'sample.pdf',{type:'application/pdf'}));
  assert.equal((await request('uploads',wrong,advocate.session)).status,422);
  await request('auth/logout',{},advocate.session);
  assert.equal((await request('dashboard',undefined,advocate.session)).status,401);
  const recovered = await request('auth/recovery',{email:advocate.body.user.email});
  assert.equal((await request('auth/reset',{token:recovered.body.preview_token,password:'New-test-only-password-27'})).status,200);
  assert.equal((await request('auth/reset',{token:recovered.body.preview_token,password:'Other-test-only-password-27'})).status,422);
  assert.equal((await request('auth/login',{email:advocate.body.user.email,password:'New-test-only-password-27'})).status,200);
});

test('production omits preview data, encrypts uploads, and permits a one-time office bootstrap',async () => {
  const {request,login,env} = context(true);
  const production = await request('public');
  assert.equal(production.body.preview,false);
  assert.equal(production.body.entries.length,0);
  assert.equal((await request('auth/demo',{})).status,404);
  const key = {'X-Bootstrap-Token':env.PORTAL_BOOTSTRAP_TOKEN};
  const params = {name:'Production Test Admin',email:'office@example.test',password:'Not-a-live-password-743'};
  const bootstrap = await request('auth/bootstrap',params,undefined,key);
  assert.equal(bootstrap.status,200);
  assert.notEqual(env.DB.raw.prepare('SELECT otp FROM users WHERE role=?').get('superadmin').otp,bootstrap.body.authenticator_key);
  assert.equal((await request('auth/bootstrap',params,undefined,key)).status,409);
  const otp = await totp(bootstrap.body.authenticator_key,Math.floor(Date.now()/30000));
  const office = await request('auth/login',{...params,otp,office:true});
  const advocate = await login('Applicant A',office.session);
  const bytes = '%PDF-1.4\nConfidential document';
  const files = new FormData();
  files.set('file',new File([bytes],'enrollment.pdf',{type:'application/pdf'}));
  const upload = await request('uploads',files,advocate.session);
  assert.equal(upload.status,200);
  const stored = await env.BUCKET.get(upload.body.id);
  assert.match(stored.customMetadata.iv,/^[a-f0-9]{24}$/);
  assert.notEqual(new TextDecoder().decode(await stored.arrayBuffer()),bytes);
  const download = await request('files/' + upload.body.id,undefined,advocate.session);
  assert.equal(await download.response.text(),bytes);
});

test('open admin entry is disabled and prior preview sessions are rejected',async () => {
  const {request,login,env} = context();
  await request('public');
  assert.equal((await request('auth/demo',{})).status,404);
  const {digest,plus,now} = await import('../server/core.js');
  const raw = 'ab'.repeat(32);
  env.DB.raw.prepare('INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,?)').run(await digest(raw),'preview-office-admin',plus(3600000));
  assert.equal((await request('admin',undefined,'bar_session=' + raw)).status,401);
  const advocate = await login('Role Attempt');
  assert.equal((await request('admin/staff',{name:'Escalation',email:'escalation@example.test',password:'Test-password-456456',role:'superadmin'},advocate.session)).status,403);
  assert.equal((await request('auth/bootstrap',{name:'Unauthorized',email:'unauthorized@example.test',password:'Test-password-456456'})).status,404);
  const session = (await request('session',undefined,advocate.session)).body;
  assert.equal(session.user.role,'advocate');
});


test('advocates read published notices and submit only their own files',async () => {
  const {request,login,admin,env} = context();
  const first = await login();
  const second = await login('Applicant B');
  const office = await admin();
  const publish = new FormData();
  for (const [key,value] of Object.entries({type:'notice',status:'published',title:'Office announcement',body:'Sample notice'})) publish.set(key,value);
  publish.set('file',new File(['%PDF-1.4\nNotice'],'announcement.pdf',{type:'application/pdf'}));
  assert.equal((await request('admin/content',publish,office.session)).status,200);
  const publicNotice = (await request('public')).body.entries.find((entry) => entry.title === 'Office announcement');
  for (const session of [first.session,second.session]) {
    const entries = (await request('public',undefined,session)).body.entries;
    assert.ok(entries.some((entry) => entry.id === publicNotice.id));
    assert.ok(entries.every((entry) => entry.type === 'notice'));
    assert.equal((await request('public/notice/' + publicNotice.id + '.pdf',undefined,session)).status,200);
    assert.equal((await request('files/' + publicNotice.file_id,undefined,session)).status,200);
  }
  assert.equal((await request('files/' + publicNotice.file_id)).status,200);
  const submission = new FormData();
  submission.set('file',new File(['%PDF-1.4\nAdvocate File'],'advocate.pdf',{type:'application/pdf'}));
  submission.set('user_id',second.body.user.id);
  assert.equal((await request('uploads',submission)).status,401);
  const upload = await request('uploads',submission,first.session);
  assert.equal(upload.status,200,JSON.stringify(upload.body));
  const filePath = 'files/' + upload.body.id;
  const dashboard = (await request('dashboard',undefined,first.session)).body;
  assert.deepEqual(Object.keys(dashboard),['files']);
  assert.equal(dashboard.files[0].id,upload.body.id);
  assert.deepEqual((await request('dashboard',undefined,second.session)).body.files,[]);
  assert.equal((await request(filePath,undefined,first.session)).status,200);
  assert.equal((await request(filePath,undefined,second.session)).status,404);
  assert.equal((await request(filePath)).status,404);
  assert.equal((await request(filePath,undefined,office.session)).status,200);
  for (const path of ['payments','grievances','appointments','applications','admin/content','admin/members']) {
    assert.equal((await request(path,{},first.session)).status,403,path);
  }
  assert.equal((await request('directory',undefined,first.session)).status,403);
  assert.equal((await request('admin/documents/credentials',submission,first.session)).status,403);
  submission.set('user_id',first.body.user.id);
  const credential = await request('admin/documents/credentials',submission,office.session);
  assert.equal(credential.status,200,JSON.stringify(credential.body));
  const credentialPath = 'files/' + credential.body.id;
  assert.equal((await request(credentialPath,undefined,office.session)).status,200);
  for (const session of [first.session,second.session,undefined]) {
    assert.equal((await request(credentialPath,undefined,session)).status,404);
  }
  const officeDashboard = (await request('admin',undefined,office.session)).body;
  assert.equal(officeDashboard.advocate_uploads[0].advocate_email,first.body.user.email);
  assert.equal(officeDashboard.member_credentials[0].advocate_email,first.body.user.email);
  assert.equal(officeDashboard.member_credentials[0].id,credential.body.id);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS total FROM files WHERE id=?').get(credential.body.id).total,1);
});

test('admin-only onboarding, immutable login identity, private chat, paused sessions and checkout settings',async () => {
  const {request,login,admin,env} = context();
  const details = {name:'Self Signup',email:'self@example.test',phone:'9000000000',password:'Temporary-test-password-12'};
  assert.equal((await request('auth/register',details)).status,404);
  assert.equal((await request('admin/accounts',details)).status,401);
  const office = await admin();
  const a = await login('First Advocate');
  const b = await login('Second Advocate');
  const key = a.body.user.id;
  assert.equal((await request('admin/accounts',details,a.session)).status,403);
  assert.equal((await request('admin/accounts',undefined,a.session)).status,403);
  assert.equal((await request('admin/chat/' + key,undefined,b.session)).status,403);
  assert.equal((await request('chat',{message:'Can you help?',member_id:b.body.user.id},a.session)).status,200);
  assert.equal((await request('chat',undefined,b.session)).body.rows.length,0);
  assert.equal((await request('admin/chat',undefined,office.session)).body.rows[0].id,key);
  assert.equal((await request('admin/chat/' + key,{message:'Please visit the office.'},office.session)).status,200);
  assert.deepEqual((await request('chat',undefined,a.session)).body.rows.map((row) => row.from_admin),[0,1]);

  const credentials = {login:key,password:'Test-only-passphrase-7473'};
  const otherSession = await request('auth/login',credentials);
  const change = await request('auth/password',{current_password:credentials.password,password:'Replacement-test-password-55',email:'other@example.test',name:'Other'},a.session);
  assert.equal(change.status,200);
  assert.equal((await request('session',undefined,otherSession.session)).body.user,null);
  const updated = (await request('session',undefined,a.session)).body.user;
  assert.equal(updated.email,a.body.user.email);
  assert.equal(updated.name,a.body.user.name);
  assert.equal((await request('admin/accounts',undefined,office.session)).body.rows[0].id,key);
  assert.equal((await request('auth/login',credentials)).status,401);

  const status = 'admin/accounts/' + key + '/status';
  assert.equal((await request(status,{enabled:false},office.session)).status,200);
  assert.equal((await request('chat',undefined,a.session)).status,401);
  assert.equal((await request('auth/login',{...credentials,password:'Replacement-test-password-55'})).status,401);
  assert.equal((await request(status,{enabled:true},office.session)).status,200);
  assert.equal((await request('session',undefined,a.session)).body.user,null);
  assert.equal((await request('auth/login',{...credentials,password:'Replacement-test-password-55'})).status,200);

  assert.equal((await request('admin/payment-link',{url:'http://pay.example.test/'},office.session)).status,422);
  assert.equal((await request('admin/payment-link',{url:'https://pay.example.test/checkout'},office.session)).status,200);
  assert.equal((await request('admin/payment-link',{url:''},b.session)).status,403);
  assert.equal((await request('member-payment',undefined,b.session)).body.url,'https://pay.example.test/checkout');
  assert.equal((await request('member-payment')).status,401);
  assert.equal((await request('admin/payment-link',{url:''},office.session)).status,200);
  assert.equal((await request('member-payment',undefined,b.session)).body.url,'');
  env.TEST_PREVIEW_RECOVERY = false;
  assert.equal((await request('auth/recovery',{email:b.body.user.email})).body.preview_token,undefined);
});

test('member account and chat pagination cover every row without duplicates',async () => {
  const {request,admin,login,env} = context();
  const office = await admin();
  const member = await login();
  const date = '2026-01-01T00:00:00.000Z';
  const raw = env.DB.raw;
  const insert = raw.prepare("INSERT INTO users(id,name,email,password,role,created_at,updated_at,member_updated_at) VALUES(?,?,?,'disabled','advocate',?,?,?)");
  for (let i=0;i<60;i++) insert.run('page-member-' + i,'Page member','page-' + i + '@example.test',date,date,date);
  const first = (await request('admin/accounts',undefined,office.session)).body;
  const second = (await request('admin/accounts?' + new URLSearchParams(first.next),undefined,office.session)).body;
  assert.equal(first.rows.length,50);
  assert.equal(second.rows.length,11);
  assert.equal(new Set([...first.rows,...second.rows].map((row) => row.id)).size,61);
  const memberId = member.body.user.id;
  raw.prepare('INSERT INTO member_threads VALUES(?,?)').run(memberId,date);
  const insertMessage = raw.prepare("INSERT INTO member_messages(member_id,from_admin,body,created_at) VALUES(?,0,'Message',?)");
  for (let i=0;i<56;i++) insertMessage.run(memberId,date);
  const recent = (await request('chat',undefined,member.session)).body;
  const older = (await request('chat?before=' + recent.older,undefined,member.session)).body;
  assert.equal(recent.rows.length,50);
  assert.equal(older.rows.length,6);
  assert.ok(older.rows.at(-1).sequence < recent.rows[0].sequence);
});
