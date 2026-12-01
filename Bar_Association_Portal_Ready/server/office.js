import { requireMemberAdmin, touchMember } from './members.js';
import { allPermissions, audit, authorized, checked, choice, clean, contentCommand, contentHistory, dateOnly, emailOf, expect, httpsUrl, id, now, reference, requireStaff, settingsKeys, settingCommand, stageFile, valueOf, withFile } from './core.js';
import { parseCsv } from './formats.js';

const contentTypes = ['notice','download','officer','committee','event','gallery','about','faq','link','policy','meeting','archive'];
const visibleContent = "(status IN ('published','archived') OR (status='scheduled' AND published_at<=?))";
export async function publicEntries(database) {
  return database.all(`SELECT id,type,title,category,subtitle,body,event_date,published_at,status,url,file_id,created_at FROM content
    WHERE ${visibleContent} AND type<>'archive' AND (status<>'archived' OR type='notice')
    ORDER BY CASE WHEN event_date IS NULL THEN 1 ELSE 0 END,event_date DESC,updated_at DESC LIMIT 800`,now());
}
export async function publicEntry(database,type,id) {
  return database.first(`SELECT * FROM content WHERE id=? AND type=? AND ${visibleContent}`,id,type,now());
}
export async function directoryOf(database,key,q = '',category = '') {
  const base = " FROM advocates a JOIN users u ON u.id=a.user_id JOIN memberships m ON m.user_id=u.id WHERE a.is_public=1 AND u.enabled=1 AND m.status='active'";
  const projection = 'SELECT u.id,u.name,a.enrollment,a.category,m.number AS membership';
  if (key) {
    const member = await database.first(projection + base + ' AND u.id=?',key);
    expect(member,404,'This directory entry is unavailable.');
    return {member};
  }
  const term = '%' + q.toLowerCase().slice(0,120) + '%';
  const members = await database.all(projection + base + " AND (?='' OR a.category=?) AND (LOWER(u.name) LIKE ? OR LOWER(a.enrollment) LIKE ? OR LOWER(m.number) LIKE ?) ORDER BY u.name LIMIT 150",category,category,term,term,term);
  const categories = (await database.all('SELECT DISTINCT a.category' + base + ' ORDER BY a.category')).map((x) => x.category).filter(Boolean);
  return {members,categories};
}

export async function officeDashboard(database,user,enabled) {
  requireStaff(user);
  const permission = (key,fn) => authorized(user,key) ? fn() : Promise.resolve([]);
  const staffScope = user.role === 'staff' ? ' AND (a.assignee IS NULL OR a.assignee=?)' : '';
  const staffArgs = staffScope ? [user.id] : [];
  const rows = (sql,...values) => database.all(sql, ...values);
  const options = [
    ['members','members', () => rows("SELECT u.id,u.name,u.email,a.enrollment,a.category,a.is_public,m.number,m.status,m.expiry FROM users u JOIN advocates a ON a.user_id=u.id LEFT JOIN memberships m ON m.user_id=u.id WHERE u.role='advocate' ORDER BY u.name LIMIT 500")],
    ['applications','applications', () => rows("SELECT a.id,a.reference,a.kind,a.status,a.updated_at,u.name FROM applications a JOIN users u ON u.id=a.user_id WHERE 1=1" + staffScope + " ORDER BY a.updated_at DESC LIMIT 500",...staffArgs)],
    ['grievances','grievances', () => rows("SELECT a.id,a.reference,a.category,a.status,a.updated_at FROM grievances a WHERE 1=1" + staffScope + " ORDER BY a.updated_at DESC LIMIT 500",...staffArgs)],
    ['content','content', () => rows('SELECT * FROM content ORDER BY updated_at DESC LIMIT 500')],
    ['advocate_uploads','applications', () => rows("SELECT f.id,f.name,f.size,f.created_at,u.name AS advocate_name,u.email AS advocate_email FROM files f JOIN users u ON u.id=f.owner_id WHERE f.parent_type='advocate_submission' ORDER BY f.created_at DESC,f.id DESC LIMIT 500")],
    ['member_credentials','documents', () => rows("SELECT f.id,f.name,f.size,f.created_at,u.name AS advocate_name,u.email AS advocate_email FROM files f JOIN users u ON u.id=f.parent_id WHERE f.parent_type='member_credential' ORDER BY f.created_at DESC,f.id DESC LIMIT 500")],
    ['enquiries','content', () => rows('SELECT * FROM enquiries ORDER BY created_at DESC LIMIT 150')],
    ['appointments','appointments', () => rows('SELECT a.*,u.name FROM appointments a JOIN users u ON u.id=a.user_id ORDER BY a.updated_at DESC LIMIT 500')],
    ['documents','documents', () => rows('SELECT id,number,token,kind,status,created_at FROM documents ORDER BY created_at DESC LIMIT 500')],
    ['payments','payments', () => rows('SELECT id,reference,kind,amount,status,created_at FROM payments ORDER BY created_at DESC LIMIT 500')],
    ['audit','audit', () => rows('SELECT a.action,a.target,a.created_at,u.name AS actor_name FROM audit a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 500')],
    ['staff_accounts','settings', () => rows("SELECT id,name,email,role,enabled FROM users WHERE role<>'advocate' ORDER BY name")],
    ['assignees',null, () => rows("SELECT id,name FROM users WHERE role<>'advocate' AND enabled=1 ORDER BY name")],
    ['role_rows','settings', () => rows('SELECT role,permission FROM role_permissions ORDER BY role,permission')]
  ];
  const result = Object.fromEntries(await Promise.all(options.map(async ([key,perm,fn]) => [key,perm ? await permission(perm,fn) : await fn()])));
  // Issuers need the name and identifier only, independently of member-management permission.
  if (!authorized(user,'members') && authorized(user,'documents')) {
    result.members = await rows("SELECT id,name FROM users WHERE role='advocate' AND enabled=1 ORDER BY name LIMIT 500");
  }
  const activity = result.audit.slice(0,10);
  const stats = {};
  if (authorized(user,'members')) Object.assign(stats,await database.first("SELECT (SELECT COUNT(*) FROM advocates) AS registered_advocates,(SELECT COUNT(*) FROM memberships WHERE status='active') AS active_members"));
  if (authorized(user,'applications')) Object.assign(stats,await database.first(`SELECT COALESCE(SUM(status IN('Submitted','Under review','Correction requested')),0) AS pending_applications,
    COALESCE(SUM(status='Approved'),0) AS approved_applications,COALESCE(SUM(status='Rejected'),0) AS rejected_applications,
    COALESCE(SUM(kind='Membership renewal' AND status IN('Submitted','Under review','Correction requested')),0) AS pending_renewals FROM applications a WHERE 1=1${staffScope}`,...staffArgs));
  if (authorized(user,'grievances')) Object.assign(stats,await database.first(`SELECT COUNT(*) AS grievances,COALESCE(SUM(status IN ('Resolved','Closed')),0) AS resolved_grievances FROM grievances a WHERE 1=1${staffScope}`,...staffArgs));
  if (authorized(user,'payments')) Object.assign(stats,await database.first("SELECT COALESCE(SUM(amount),0) AS payments_collected FROM payments WHERE status='confirmed'"));
  const roles = {};
  for (const row of result.role_rows) (roles[row.role] ||= []).push(row.permission);
  delete result.role_rows;
  return { ...result, stats, activity, roles, payment_enabled:enabled };
}
export async function storeMemberFile(database,env,user,data,memberId,type) {
  const submission = type === 'advocate_submission';
  const file = await stageFile(env,data,user,type,memberId);
  expect(file,422,'Choose a file to upload.');
  await withFile(env,file,() => database.batch([
    file.command,
    ...submission ? [touchMember(memberId)] : [],
    audit(user,submission ? 'Advocate file submitted' : 'Member credential uploaded',file.id)
  ]));
  return {id:file.id,message:submission ? 'Your file was submitted to the office.' : 'Private member credential saved.'};
}

function publicationDate(value) {
  if (!value) return null;
  expect(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value),422,'Enter a valid scheduled publication time.');
  dateOnly(value.slice(0,10));
  const parsed = new Date(value + ':00+05:30');
  expect(Number.isFinite(+parsed),422,'Enter a valid scheduled publication time.');
  return parsed.toISOString();
}
export async function saveContent(database,env,user,data) {
  requireStaff(user,'content');
  const key = clean(data,'id',80);
  const prior = key ? await database.first('SELECT * FROM content WHERE id=?',key) : null;
  expect(!key || prior,404,'This content record is unavailable.');
  const type = choice(clean(data,'type'),contentTypes);
  const status = choice(clean(data,'status'),['draft','in review','published','scheduled','unpublished','archived']);
  const publishing = authorized(user,'publish');
  expect(publishing || (['draft','in review'].includes(status) && (!prior || ['draft','in review'].includes(prior.status))),403,'Publication and changes to approved content require publisher permission.');
  expect(type !== 'archive' || ['draft','in review','archived'].includes(status),422,'Private archive records cannot be published.');
  const eventDate = dateOnly(clean(data,'event_date',10));
  const scheduled = publicationDate(clean(data,'published_at',16));
  if (status === 'scheduled') expect(scheduled && scheduled > now(),422,'Choose a future date and time for scheduled publication.');
  const entry = {
    id:prior?.id || id(),type,status,title:clean(data,'title',180,true),category:clean(data,'category',100),subtitle:clean(data,'subtitle',160),
    body:clean(data,'body',5000),event_date:eventDate,published_at:status === 'scheduled' ? scheduled : status === 'published' ? now() : prior?.published_at,
    url:httpsUrl(clean(data,'url',1000)),attendance:type === 'meeting' ? clean(data,'attendance',5000) : '',
    version:(prior?.version || 0)+1,created_at:prior?.created_at
  };
  if (type === 'link') expect(entry.url,422,'Enter the approved HTTPS link.');
  const file = await stageFile(env,data,user,'content',entry.id,['officer','gallery'].includes(type),type === 'notice');
  entry.file_id = file?.id || prior?.file_id;
  await withFile(env,file,() => database.batch([
    ...file ? [file.command] : [],contentCommand(entry),contentHistory(entry),audit(user,`Content ${status}`,entry.id)
  ]));
  return {message:'Content saved.'};
}
function memberStatements(data,prior = null) {
  const idValue = prior?.id || id();
  const name = clean(data,'name',120,true);
  const enrollment = clean(data,'enrollment',80) || null;
  const status = choice(clean(data,'status') || 'registered',['registered','active','suspended','inactive']);
  const expiry = dateOnly(clean(data,'expiry',10));
  expect(status === 'registered' || enrollment,422,'Enter an enrollment number for an established membership.');
  const category = clean(data,'category',80) || 'General';
  const publicValue = checked(data,'is_public') && status === 'active' ? 1 : 0;
  const cmd = [
    prior ? ['UPDATE users SET name=?,updated_at=? WHERE id=?',name,now(),idValue]
      : ['INSERT INTO users(id,name,email,password,role,created_at,updated_at,member_updated_at) VALUES(?,?,?,?,?,?,?,?)',idValue,name,emailOf(data),'invitation-pending','advocate',now(),now(),now()],
    ['INSERT INTO advocates(user_id,enrollment,category,is_public,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET enrollment=excluded.enrollment,category=excluded.category,is_public=excluded.is_public,updated_at=excluded.updated_at',idValue,enrollment,category,publicValue,now()]
  ];
  if (status !== 'registered') cmd.push(
    ['INSERT INTO memberships(user_id,number,status,expiry,created_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET status=excluded.status,expiry=excluded.expiry,updated_at=excluded.updated_at',idValue,reference('MEM'),status,expiry,now(),now()]
  );
  else if (prior) cmd.push(["UPDATE memberships SET status='inactive',updated_at=? WHERE user_id=?",now(),idValue]);
  return {id:idValue,cmd};
}
export async function saveMember(database,user,data) {
  requireStaff(user,'members');
  const key = clean(data,'id',80);
  if (!key) requireMemberAdmin(user);
  const prior = key ? await database.first("SELECT id FROM users WHERE id=? AND role='advocate'",key) : null;
  expect(!key || prior,404,'This member record is unavailable.');
  const {id:uid,cmd} = memberStatements(data,prior);
  try { await database.batch([...cmd,audit(user,key ? 'Member record updated' : 'Member record created',uid)]); }
  catch (error) {
    if (/unique constraint/i.test(error.message)) expect(false,409,'A record already uses this email or enrollment number.');
    throw error;
  }
  return {message:'Member record saved.'};
}
export async function importRecords(database,user,data,type) {
  if (type === 'notice') requireStaff(user,'content');
  else requireMemberAdmin(user);
  const file = valueOf(data,'file');
  expect(file?.size && file.size <= 150000 && /\.csv$/i.test(file.name),422,'Choose a UTF-8 CSV file of at most 150 KB.');
  const list = parseCsv(await file.text());
  expect(list.length > 0 && list.length <= 40,422,'Provide between 1 and 40 valid data rows per import.');
  const commands = [];
  for (const row of list) {
    if (type === 'notice') {
      const entry = {id:id(),type:'notice',status:'draft',title:clean(row,'title',180,true),category:clean(row,'category',100),
        body:clean(row,'body',5000),event_date:dateOnly(clean(row,'event_date',10))};
      commands.push(contentCommand(entry),contentHistory(entry));
    } else commands.push(...memberStatements({...row,status:row.enrollment ? 'active' : 'registered'}).cmd);
  }
  try { await database.batch([...commands,audit(user,`${type === 'notice' ? 'Notices' : 'Members'} imported`,String(list.length))]); }
  catch (error) {
    if (/unique constraint/i.test(error.message)) expect(false,409,'The file contains an existing or duplicate email or enrollment number. No records were added.');
    throw error;
  }
  return {message:`${list.length} records imported.`};
}
export async function saveSettings(database,user,data) {
  requireStaff(user,'settings');
  const values = settingsKeys.map((key) => {
    const value = clean(data,key,1000,key === 'name');
    if (key.endsWith('_url')) return [key,httpsUrl(value)];
    if (key.endsWith('_fee')) expect(value === '' || /^\d{1,7}(?:\.\d{1,2})?$/.test(value),422,'Enter a fee in rupees with up to two decimal places.');
    if (key === 'email' && value) emailOf({email:value});
    if (/^(notification_)/.test(key)) expect(value.length <= 1000,422,'Notification template is too long.');
    if (key === 'registration_fields') expect(value.split(',').every((x) => ['','parent_name','dob','gender','enrollment_date','permanent_address','present_address'].includes(x.trim())),422,'One or more application field names are unsupported.');
    return [key,value];
  });
  await database.batch([...values.map(([key,value]) => settingCommand(key,value)),audit(user,'Website settings updated','Institution')]);
  return {message:'Settings saved.'};
}
export async function saveRoles(database,user,data) {
  expect(user?.role === 'superadmin',403,'This function requires the Super Administrator role.');
  const roles = ['president','secretary','staff'];
  await database.batch([
    ["DELETE FROM role_permissions WHERE role IN ('president','secretary','staff')"],
    ...roles.flatMap((role) => allPermissions.filter((key) => checked(data,role + ':' + key)).map((key) => [
      'INSERT INTO role_permissions(role,permission) VALUES(?,?)',role,key])),
    audit(user,'Office permissions modified','Role configuration')
  ]);
  return {message:'Role permissions updated.'};
}
export async function saveStaffStatus(database,user,key,data) {
  expect(user?.role === 'superadmin',403,'This function requires the Super Administrator role.');
  const item = await database.first("SELECT id,role FROM users WHERE id=? AND role<>'advocate'",key);
  expect(item && item.id !== user.id && !item.id.startsWith('preview-'),404,'This office account cannot be changed.');
  const enabled = checked(data,'enabled') ? 1 : 0;
  await database.batch([
    ['UPDATE users SET enabled=?,updated_at=? WHERE id=?',enabled,now(),key],
    ...enabled ? [] : [['DELETE FROM sessions WHERE user_id=?',key]],
    audit(user,enabled ? 'Office account reactivated' : 'Office account deactivated',key)
  ]);
  return {message:'Office account updated.'};
}
const reports = {
  members: { query:'SELECT u.name,a.enrollment,m.number,m.status,m.expiry,u.created_at FROM users u JOIN advocates a ON a.user_id=u.id LEFT JOIN memberships m ON m.user_id=u.id WHERE 1=1',date:'u.created_at',headers:['Name','Enrollment','Membership','Status','Expiry','Added'] },
  applications: { query:'SELECT a.reference,a.kind,a.status,a.verification,a.created_at,a.updated_at FROM applications a WHERE 1=1', date:'a.created_at', headers:['Reference','Type','Status','Verification','Submitted','Updated'] },
  renewals: { query:"SELECT a.reference,a.status,m.number,m.expiry,a.created_at FROM applications a LEFT JOIN memberships m ON m.user_id=a.user_id WHERE a.kind='Membership renewal'", date:'a.created_at', headers:['Reference','Status','Membership','Expiry','Submitted'] },
  payments: { query:'SELECT reference,kind,amount,status,created_at FROM payments WHERE 1=1', date:'created_at', headers:['Reference','Purpose','Amount (paise)','Status','Created'] },
  grievances: { query:'SELECT reference,category,status,created_at,updated_at FROM grievances WHERE 1=1', date:'created_at', headers:['Reference','Category','Status','Submitted','Updated'] },
  notices: { query:"SELECT title,category,status,published_at,version,created_at FROM content WHERE type='notice'", date:'created_at', headers:['Title','Category','Status','Published','Version','Created'] },
  activity: { query:'SELECT created_at,action,target FROM audit WHERE 1=1', date:'created_at', headers:['Timestamp','Action','Target'] }
};
export async function reportData(database,actor,key,args) {
  requireStaff(actor,'reports');
  expect(Object.hasOwn(reports,key),404,'Report unavailable.');
  const rule = reports[key];
  const from = dateOnly(args.get('from'));
  const to = dateOnly(args.get('to'));
  expect(!from || !to || from <= to,422,'The start date must be on or before the end date.');
  const clauses = [], params = [];
  if (from) { clauses.push(`${rule.date}>=?`); params.push(new Date(from + 'T00:00:00+05:30').toISOString()); }
  if (to) { clauses.push(`${rule.date}<?`); params.push(new Date(new Date(to + 'T00:00:00+05:30').getTime() + 86400000).toISOString()); }
  if (actor.role === 'staff' && ['applications','renewals'].includes(key)) { clauses.push('(a.assignee IS NULL OR a.assignee=?)'); params.push(actor.id); }
  const rows = await database.all(rule.query + clauses.map((x) => ' AND ' + x).join('') + ` ORDER BY ${rule.date} DESC LIMIT 5000`, ...params);
  await database.run(...audit(actor,'Report exported',key));
  if (key === 'activity') {
    const groups = new Map();
    for (const row of rows) {
      const month = new Date(new Date(row.created_at).getTime() + 19800000).toISOString().slice(0,7);
      groups.set(month,(groups.get(month) || 0) + 1);
    }
    const year = new Map();
    for (const [month,count] of groups) year.set(month.slice(0,4),(year.get(month.slice(0,4)) || 0) + count);
    return [['Period','Activity count'],...groups,...Array.from(year,([key,count]) => [key + ' total',count]),[],rule.headers,...rows.map(Object.values)];
  }
  return [rule.headers,...rows.map(Object.values)];
}
