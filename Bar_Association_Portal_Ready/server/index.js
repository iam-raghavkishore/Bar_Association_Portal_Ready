import { memberChat, memberIndex, memberPaymentLink, setMemberStatus } from './members.js';
import { audit, authorized, bytesFromHex, clean, constantEqual, dataOf, db, decrypt, emailOf, expect, FormLimit, getSettings, id, isPreview, now, Problem, productionReady, providerEnabled, provision, requireAdvocate, requireStaff, requireUser, settingsKeys } from './core.js';
import { adminMemberPassword, changeMemberPassword, createMemberAccount, getUser, rate, recovery, reset, signIn, signOut, staffAccount } from './auth.js';
import { appointment, canReadRecord, issueDocument, recordOf, reviewApplication, revokeDocument, updateGrievanceRecord } from './workflows.js';
import { directoryOf, importRecords, officeDashboard, publicEntries, publicEntry, reportData, saveContent, saveMember, saveRoles, saveSettings, saveStaffStatus, storeMemberFile } from './office.js';
import { csv, makePdf, xlsx } from './formats.js';
import { gatewayWebhook, requestRefund } from './payments.js';

const secureHeaders = {
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};
const response = (body,status = 200,headers = {}) => new Response(body,{status,headers:{...secureHeaders,'Cache-Control':'no-store',...headers}});
const json = (data,status = 200,headers = {}) => response(JSON.stringify(data),status,{'Content-Type':'application/json; charset=utf-8',...headers});
function sessionResult({cookie,...data}) { return json(data,200,{'Set-Cookie':cookie}); }
function attachment(data,name,type,download = true) {
  return response(data,200,{'Content-Type':type,'Content-Disposition':`${download ? 'attachment' : 'inline'}; filename="${name.replace(/[^a-z0-9 ._-]/gi,'_')}"`});
}
const pdf = (data,name) => attachment(data,name,'application/pdf');
const validKey = (value) => /^[a-z0-9-]{1,81}$/i.test(value || '');

async function downloadFile(database,user,env,key) {
  const file = await database.first('SELECT * FROM files WHERE id=?',key);
  expect(file,404,'This attachment is unavailable.');
  let permission = false;
  if (file.parent_type === 'content') {
    const content = await database.first('SELECT type,file_id FROM content WHERE id=?',file.parent_id);
    const publicItem = content && content.type !== 'archive' && await publicEntry(database,content.type,file.parent_id);
    const publicAttachment = publicItem?.file_id === file.id && (publicItem.status !== 'archived' || publicItem.type === 'notice');
    permission = user?.role === 'advocate' ? Boolean(publicAttachment && publicItem.type === 'notice') : Boolean(authorized(user,'content') || publicAttachment);
  } else if (file.parent_type === 'advocate_submission') {
    permission = user?.id === file.owner_id || authorized(user,'applications');
  } else if (file.parent_type === 'member_credential') {
    permission = Boolean(authorized(user,'documents'));
  } else if (['application','grievance'].includes(file.parent_type)) {
    const table = file.parent_type === 'application' ? 'applications' : 'grievances';
    const parent = await database.first(`SELECT user_id,assignee FROM ${table} WHERE id=?`,file.parent_id);
    permission = Boolean(user?.role !== 'advocate' && parent && canReadRecord(user,table,parent));
  }
  expect(permission,404,'This attachment is unavailable.');
  const stored = await env.BUCKET?.get(key);
  expect(stored,404,'This attachment is unavailable.');
  const sensitive = file.parent_type !== 'content' || file.mime === 'application/pdf';
  let bytes = await stored.arrayBuffer();
  if (stored.customMetadata?.iv) bytes = await decrypt(bytes,bytesFromHex(stored.customMetadata.iv),env,key);
  if (user && sensitive) await database.run(...audit(user,'Attachment downloaded',key));
  return attachment(bytes,file.name,file.mime,sensitive);
}

async function getAction(database,request,env,url,user,parts) {
  const [scope,a,b,c] = parts;
  const preview = isPreview(env);
  if (scope === 'public' && !a) {
    const [settings,entries] = await Promise.all([getSettings(database),publicEntries(database)]);
    return {preview,settings:Object.fromEntries(settingsKeys.map((key) => [key,settings[key] || ''])),
      entries:user?.role === 'advocate' ? entries.filter((entry) => entry.type === 'notice') : entries};
  }
  if (scope === 'chat' && !a) return memberChat(database,user,null,url.searchParams);
  if (scope === 'member-payment' && !a) return memberPaymentLink(database,user);
  if (scope === 'admin' && a === 'accounts' && !b) return memberIndex(database,user,url.searchParams);
  if (scope === 'admin' && a === 'chat') return b ? memberChat(database,user,b,url.searchParams) : memberIndex(database,user,url.searchParams,true);
  if (scope === 'admin' && a === 'payment-link' && !b) return memberPaymentLink(database,user,null,true);
  if (user?.role === 'advocate') {
    const readsAllowed = ['session','dashboard','files'].includes(scope) || (scope === 'public' && a === 'notice');
    expect(readsAllowed,403,'This account can read notices and manage its own file submissions.');
  }
  if (scope === 'public' && ['notice','download'].includes(a) && b?.endsWith('.pdf')) {
    const item = await publicEntry(database,a,b.slice(0,-4));
    expect(item && (item.status !== 'archived' || a === 'notice'),404,'This document is unavailable.');
    const settings = await getSettings(database);
    const lines = [item.category || '', item.event_date || item.published_at?.slice(0,10), '', item.body || ''];
    if (a === 'download' && preview) {
      const rows = item.category === 'Renewal' ? ['Membership number','Full name','Enrollment number','Renewal period','Mobile or email']
        : item.category === 'Membership' ? ['Full name','Bar Council enrollment number','State Bar Council','Court affiliation','Mobile or email'] : ['Full name','Membership or application reference','Service requested','Contact'];
      lines.push('',...rows.map((name) => name + ': ____________________________'),'', 'Notes: ____________________________________________________', 'Applicant signature: __________________    Date: ______________');
    }
    if (a === 'download' && !preview) expect(item.file_id,404,'The office has not attached an approved form.');
    if (a === 'download' && item.file_id) return downloadFile(database,user,env,item.file_id);
    return pdf(makePdf(settings.name,item.title,lines,{preview}),b);
  }
  if (scope === 'session' && !a) return {user};
  if (scope === 'directory') return directoryOf(database,a,url.searchParams.get('q') || '',url.searchParams.get('category') || '');
  if (scope === 'dashboard' && !a) {
    requireAdvocate(user);
    const files = await database.all(
      "SELECT id,name,size,created_at FROM files WHERE parent_type='advocate_submission' AND parent_id=? AND owner_id=? ORDER BY created_at DESC,id DESC LIMIT 500",user.id,user.id);
    return {files};
  }
  if (scope === 'admin' && !a) return officeDashboard(database,user,providerEnabled(env));
  if (scope === 'admin' && a === 'content' && c === 'history') {
    requireStaff(user,'content');
    return {rows:await database.all('SELECT version,title,status,created_at FROM content_history WHERE content_id=? ORDER BY version DESC',b)};
  }
  if (scope === 'admin' && a === 'reports' && b?.includes('.')) {
    const [kind,format] = b.split('.');
    expect(['pdf','csv','xlsx'].includes(format),404,'Unsupported report format.');
    const rows = await reportData(database,user,kind,url.searchParams);
    if (format === 'xlsx') return attachment(xlsx(rows),b,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    if (format === 'csv') return attachment(csv(rows),b,'text/csv; charset=utf-8');
    const settings = await getSettings(database);
    return pdf(makePdf(settings.name,`Report: ${kind}`,rows.map((row) => row.join('  |  ')),{preview}),b);
  }
  if (scope === 'files' && validKey(a)) return downloadFile(database,user,env,a);
  if (['applications','grievances'].includes(scope) && validKey(a)) {
    requireStaff(user,scope);
    const item = await recordOf(database,user,env,scope === 'applications' ? 'application' : 'grievance',a);
    if (scope === 'applications' && b === 'acknowledgement.pdf') {
      const settings = await getSettings(database);
      return pdf(makePdf(settings.name,'Application acknowledgement',[
        `Reference: ${item.reference}`,`Applicant: ${item.name}`,`Service: ${item.kind}`,`Submitted: ${item.created_at.slice(0,10)}`,
        `Status: ${item.status}`,'', 'Keep this reference to check your application status.','Portal-generated acknowledgement.'
      ],{preview}),item.reference + '.pdf');
    }
    return item;
  }
  if (scope === 'certificates' && a?.endsWith('.pdf')) {
    requireUser(user);
    const item = await database.first('SELECT * FROM documents WHERE id=?',a.slice(0,-4));
    expect(item && (item.user_id === user.id || authorized(user,'documents') || (item.kind === 'Payment receipt' && authorized(user,'payments'))),404,'This document is unavailable.');
    const qrUrl = (env.PORTAL_ORIGIN || new URL(request.url).origin) + '/#/verify?reference=' + item.token;
    await database.run(...audit(user,'Issued document downloaded',item.number));
    return pdf(makePdf(item.issuer,item.kind,[
      `Document number: ${item.number}`,`Holder: ${item.holder}`,`Issued: ${item.created_at.slice(0,10)}  |  Status: ${item.status.toUpperCase()}`,
      '',item.note,'',item.signatory ? 'Authorized signatory: ' + item.signatory : '',item.footer || '',
      'Portal-generated record. No digital signature is applied.','',`Verification code: ${item.token}`,qrUrl
    ],{url:qrUrl,preview}),item.number + '.pdf');
  }
  throw new Problem(404,'This endpoint is unavailable.');
}

async function postAction(database,request,env,ctx,user,parts,data) {
  const [scope,a,b,c] = parts;
  if (scope === 'auth') {
    if (a === 'password') return changeMemberPassword(database,request,env,user,data);
    if (a === 'login') return sessionResult(await signIn(database,request,env,data));
    if (a === 'logout') return sessionResult(await signOut(database,request,user));
    if (a === 'recovery') return recovery(database,request,env,data);
    if (a === 'reset') return reset(database,request,env,data);
    if (a === 'bootstrap') {
      const secret = request.headers.get('x-bootstrap-token') || '';
      expect(env.PORTAL_BOOTSTRAP_TOKEN?.length >= 32 && constantEqual(secret,env.PORTAL_BOOTSTRAP_TOKEN),404,'This endpoint is unavailable.');
      return staffAccount(database,env,user,data,true);
    }
  }
  if (scope === 'chat' && !a) {
    requireAdvocate(user);
    await rate(database,request,'member-chat',30,user.id,60);
    return memberChat(database,user,null,null,data);
  }
  if (scope === 'uploads' && !a) {
    requireAdvocate(user);
    await rate(database,request,'advocate-upload',20,user.id);
    return storeMemberFile(database,env,user,data,user.id,'advocate_submission');
  }
  if (user?.role === 'advocate') expect(false,403,'This account can read notices and manage its own file submissions.');
  if (scope === 'track') {
    await rate(database,request,'track',25);
    const email = emailOf(data);
    const record = await database.first('SELECT a.reference,a.kind,a.status,a.updated_at AS date FROM applications a JOIN users u ON u.id=a.user_id WHERE a.reference=? AND u.email=?',clean(data,'reference',100,true),email);
    expect(record,404,'No application matches that reference and email.');
    return {...record,preview:isPreview(env)};
  }
  if (scope === 'verify') {
    await rate(database,request,'verify-document',30);
    const code = clean(data,'reference',100,true);
    const doc = await database.first('SELECT number,kind,status,created_at AS date FROM documents WHERE token=? OR number=?',code,code);
    expect(doc,404,'No document matches that code.');
    return {...doc,preview:isPreview(env)};
  }
  if (scope === 'enquiries') {
    await rate(database,request,'contact-enquiry',12);
    const key = id();
    await database.batch([['INSERT INTO enquiries(id,name,email,subject,message,created_at) VALUES(?,?,?,?,?,?)',key,clean(data,'name',120,true),
      emailOf(data),clean(data,'subject',180,true),clean(data,'message',5000,true),now()],audit(user,'Office enquiry received',key)]);
    return {message:'Enquiry received.'};
  }
  if (scope === 'admin') {
    requireStaff(user);
    if (a === 'accounts' && !b) return createMemberAccount(database,env,user,data);
    if (a === 'accounts' && b && c === 'password') return adminMemberPassword(database,env,user,b,data);
    if (a === 'accounts' && b && c === 'status') return setMemberStatus(database,user,b,data);
    if (a === 'chat' && b && !c) return memberChat(database,user,b,null,data);
    if (a === 'payment-link' && !b) return memberPaymentLink(database,user,data,true);
    if (a === 'applications' && c === 'review') return reviewApplication(database,env,ctx,user,b,data);
    if (a === 'grievances' && c === 'review') return updateGrievanceRecord(database,env,ctx,user,b,data,true);
    if (a === 'appointments' && c === 'review') return appointment(database,user,data,b);
    if (a === 'documents') {
      if (b === 'credentials' && !c) {
        requireStaff(user,'documents');
        const memberId = clean(data,'user_id',80,true);
        expect(await database.first("SELECT id FROM users WHERE id=? AND role='advocate'",memberId),422,'Select a registered advocate.');
        await rate(database,request,'office-credential-upload',100,user.id);
        return storeMemberFile(database,env,user,data,memberId,'member_credential');
      }
      if (!b) return issueDocument(database,env,user,data);
      if (c === 'revoke') return revokeDocument(database,user,b,data);
    }
    if (a === 'content') return b === 'import' ? importRecords(database,user,data,'notice') : saveContent(database,env,user,data);
    if (a === 'members') return b === 'import' ? importRecords(database,user,data,'member') : saveMember(database,user,data);
    if (a === 'settings') return saveSettings(database,user,data);
    if (a === 'roles') return saveRoles(database,user,data);
    if (a === 'payments' && c === 'refund') return requestRefund(database,env,user,b,data);
    if (a === 'staff') {
      expect(user.role === 'superadmin',403,'This function requires the Super Administrator role.');
      return c === 'status' ? saveStaffStatus(database,user,b,data) : staffAccount(database,env,user,data);
    }
  }
  throw new Problem(404,'This endpoint is unavailable.');
}
export function createSite(assets) {
  return {
    async fetch(request,env = {},ctx) {
      const url = new URL(request.url);
      const method = request.method.toUpperCase();
      if (!url.pathname.startsWith('/api/')) {
        const asset = assets.get(url.pathname) || (url.pathname === '/' ? assets.get('/') : null);
        if (!asset || !['GET','HEAD'].includes(method)) return response('Page unavailable',404,{'Content-Type':'text/plain; charset=utf-8'});
        return response(method === 'HEAD' ? null : asset.body,200,{'Content-Type':asset.type,'Cache-Control':url.pathname === '/' ? 'no-cache' : 'public, max-age=300'});
      }
      try {
        expect(productionReady(env),503,'The office must configure the production encryption key.');
        const database = db(env);
        await provision(database,env);
        if (!isPreview(env)) {
          const marker = await database.first("SELECT value FROM settings WHERE key='_initialized'");
          expect(marker?.value === 'production',503,'Production requires a new database without preview records.');
        }
        const parts = url.pathname.slice(5).split('/').filter(Boolean).map(decodeURIComponent);
        if (method === 'POST' && parts.join('/') === 'payments/gateway/webhook') return json(await gatewayWebhook(database,env,ctx,request));
        if (method === 'POST') {
          const origin = request.headers.get('origin');
          const expected = env.PORTAL_ORIGIN || url.origin;
          const bootstrap = parts.join('/') === 'auth/bootstrap';
          expect((bootstrap && !origin) || (origin && origin === expected && request.headers.get('sec-fetch-site') !== 'cross-site'),403,'This request must be submitted from the portal.');
        }
        const user = await getUser(database,request);
        let result;
        if (method === 'GET') result = await getAction(database,request,env,url,user,parts);
        else if (method === 'POST') {
          const type = request.headers.get('content-type') || '';
          const canUpload = ['uploads','admin'].includes(parts[0]) && type.startsWith('multipart/form-data');
          const data = await dataOf(request,canUpload ? FormLimit : 24000);
          result = await postAction(database,request,env,ctx,user,parts,data);
        } else throw new Problem(405,'This request method is unavailable.');
        return result instanceof Response ? result : json(result);
      } catch (error) {
        if (error instanceof Problem) return json({error:error.message},error.status);
        if (/unique constraint/i.test(error.message || '')) return json({error:'This record already exists or changed during the request. Refresh and try again.'},409);
        console.error('Portal operation failed',request.method,url.pathname,error?.message);
        return json({error:'The service could not complete your request. Please try again later.'},500);
      }
    }
  };
}
