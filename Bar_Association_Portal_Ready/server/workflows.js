import { audit, authorized, checked, choice, clean, dateOnly, documentKinds, expect, getSettings, id, isPreview, notification, now, randomHex, reference, requireAdvocate, requireStaff, requireUser, seal, sendNotice, stageFile, today, unseal, withFile } from './core.js';

const applicationKinds = ['New membership','Membership renewal','Profile update','No-dues certificate','Identity card'];
const grievanceCategories = ['Membership','Payment','Office service','Documents','Other'];
const grievanceStatuses = ['Submitted','Under review','Assigned','Awaiting information','Resolved','Closed','Rejected'];
const workflowPermission = {application:'applications',grievance:'grievances'};
const modifiable = ['Submitted','Under review','Correction requested'];
function changed(result) { expect(result?.meta?.changes,409,'This record changed while you were working. Refresh and try again.'); }
function canReview(user,permission,assignee) {
  return user?.role !== 'advocate' && authorized(user,permission) && (user.role !== 'staff' || !assignee || assignee === user.id);
}
export function canReadRecord(user,permission,record) {
  return Boolean(user && (record.user_id === user.id || canReview(user,permission,record.assignee)));
}
const updateApplication = (actor,key,status,message) =>
  ['INSERT INTO application_updates(id,application_id,actor_id,status,message,created_at) VALUES(?,?,?,?,?,?)',id(),key,actor.id,status,message,now()];
const updateGrievance = (actor,key,status,message,internal = false) =>
  ['INSERT INTO grievance_updates(id,grievance_id,actor_id,status,message,internal,created_at) VALUES(?,?,?,?,?,?,?)',id(),key,actor.id,status,message,internal ? 1 : 0,now()];
export async function recordOf(database,user,env,kind,key) {
  requireUser(user);
  const source = kind === 'application' ? 'applications' : 'grievances';
  const record = await database.first(`SELECT a.*,u.name FROM ${source} a JOIN users u ON u.id=a.user_id WHERE a.id=?`,key);
  expect(record && canReadRecord(user,workflowPermission[kind],record),404,'This record is unavailable.');
  const fileQuery = database.all('SELECT id,name,mime,size FROM files WHERE parent_type=? AND parent_id=? ORDER BY created_at',kind,key);
  if (kind === 'application') {
    record.data = JSON.parse(await unseal(record.data,env,record.id));
    record.history = await database.all('SELECT status,message,created_at FROM application_updates WHERE application_id=? ORDER BY created_at DESC',key);
  } else {
    record.description = await unseal(record.description,env,record.id);
    record.history = await database.all('SELECT status,message,created_at,internal FROM grievance_updates WHERE grievance_id=? AND (?=1 OR internal=0) ORDER BY created_at DESC',key,user.role === 'advocate' ? 0 : 1);
  }
  record.files = await fileQuery;
  return record;
}
export async function assigneeOf(database,data) {
  const value = clean(data,'assignee',80);
  if (!value) return null;
  expect(await database.first("SELECT id FROM users WHERE id=? AND role<>'advocate' AND enabled=1",value),422,'Select an authorized office account.');
  return value;
}
async function applicationData(database,data,kind) {
  const details = {};
  for (const [key,size] of Object.entries({
    enrollment:80,state_bar:120,court:120,note:3000,requested_name:120,requested_category:80
  })) {
    const required = kind === 'New membership' && ['enrollment','state_bar','court'].includes(key);
    const value = clean(data,key,size,required);
    if (value) details[key] = value;
  }
  const optional = (await getSettings(database)).registration_fields?.split(',').map((x) => x.trim()) || [];
  for (const key of optional) {
    if (['parent_name','gender','permanent_address','present_address'].includes(key)) {
      const value = clean(data,key,500);
      if (value) details[key] = value;
    }
    if (['dob','enrollment_date'].includes(key)) {
      const date = dateOnly(clean(data,key,10));
      if (date) {
        expect(date <= today(),422,'Enter a date on or before today.');
        details[key] = date;
      }
    }
  }
  return details;
}
export async function submitApplication(database,env,ctx,user,data,priorId) {
  requireAdvocate(user);
  const prior = priorId ? await database.first('SELECT * FROM applications WHERE id=? AND user_id=?',priorId,user.id) : null;
  if (priorId) expect(prior?.status === 'Correction requested',409,'This application is unavailable or cannot be resubmitted.');
  const kind = prior?.kind || choice(clean(data,'kind'),applicationKinds);
  const membership = await database.first('SELECT * FROM memberships WHERE user_id=?',user.id);
  if (kind === 'New membership') expect(!membership,409,'A membership record already exists for this account.');
  if (['Membership renewal','No-dues certificate','Identity card'].includes(kind)) expect(membership,422,'An existing membership is required for this service.');
  const settings = await getSettings(database);
  if (!isPreview(env)) expect(user.email_verified && user.phone_verified,422,'Verify your email and mobile number in your profile before submitting an application.');
  const key = prior?.id || id();
  const ref = prior?.reference || reference('APP');
  const stamp = now();
  const details = await applicationData(database,data,kind);
  const encrypted = await seal(JSON.stringify(details),env,key);
  const file = await stageFile(env,data,user,'application',key);
  const msg = prior ? 'Application resubmitted for office review.' : settings.notification_submission || 'Your application was received by the office.';
  const duplicates = "SELECT 1 FROM applications WHERE user_id=? AND kind=? AND status IN('Submitted','Under review','Correction requested')";
  const commands = [
    prior ? ["UPDATE applications SET status='Submitted',data=?,updated_at=? WHERE id=? AND status='Correction requested' AND updated_at=?",encrypted,stamp,key,prior.updated_at]
      : [`INSERT INTO applications(id,user_id,reference,kind,status,data,created_at,updated_at) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (${duplicates})`,key,user.id,ref,kind,'Submitted',encrypted,stamp,stamp,user.id,kind],
    ...file ? [file.command] : [],
    updateApplication(user,key,'Submitted',msg),
    notification(user.id,prior ? 'Application resubmitted' : 'Application received',`${ref} · ${msg}`),
    audit(user,prior ? 'Application resubmitted' : 'Application submitted',ref)
  ];
  // An unsuccessful conditional INSERT cannot add a history row due to its foreign key.
  const blocked = !prior && await database.first(duplicates,user.id,kind);
  if (blocked && file) await env.BUCKET.delete(file.id).catch(() => {});
  expect(!blocked,409,'An application of this type is already awaiting review.');
  await withFile(env,file,async () => {
    const result = await database.batch(commands);
    changed(result[0]);
  });
  sendNotice(env,ctx,user,'Application received',`${ref} · ${msg}`);
  return {id:key,reference:ref,message:msg};
}
export async function reviewApplication(database,env,ctx,user,key,data) {
  requireStaff(user,'applications');
  const item = await recordOf(database,user,env,'application',key);
  expect(modifiable.includes(item.status),409,'This application has already been decided.');
  const status = choice(clean(data,'status'),['Under review','Correction requested','Approved','Rejected']);
  const message = clean(data,'message',3000,['Correction requested','Rejected'].includes(status));
  const verification = choice(clean(data,'verification'),['','Verified','Unable to verify']);
  const expiry = dateOnly(clean(data,'expiry',10));
  const assignee = await assigneeOf(database,data);
  const stamp = now();
  const person = await database.first('SELECT * FROM users WHERE id=?',item.user_id);
  const details = item.data;
  const directoryApproved = checked(data,'is_public') ? 1 : 0;
  if (status === 'Approved' && item.kind === 'New membership') {
    expect(verification === 'Verified',422,'Record enrollment verification before approving membership.');
    expect(details.enrollment,422,'The application is missing an enrollment number.');
    expect(!await database.first('SELECT 1 FROM advocates WHERE enrollment=? AND user_id<>?',details.enrollment,item.user_id),409,'This enrollment number belongs to another record.');
  }
  if (status === 'Approved' && item.kind === 'Membership renewal') expect(expiry && expiry >= today(),422,'Enter a new future expiry date.');
  const guard = 'EXISTS (SELECT 1 FROM applications WHERE id=? AND updated_at=?)';
  const guardArgs = [key,stamp];
  const statements = [
    ['UPDATE applications SET status=?,assignee=?,verification=?,updated_at=? WHERE id=? AND updated_at=?',status,assignee,verification,stamp,key,item.updated_at]
  ];
  if (status === 'Approved' && item.kind === 'New membership') {
    statements.push(
      [`UPDATE advocates SET enrollment=?,state_bar=?,court=?,is_public=?,updated_at=? WHERE user_id=? AND ${guard}`,details.enrollment,details.state_bar || '',details.court || '',directoryApproved,stamp,item.user_id,...guardArgs],
      [`INSERT INTO memberships(user_id,number,status,expiry,created_at,updated_at) SELECT ?,?,?,?,?,? WHERE ${guard} ON CONFLICT(user_id) DO NOTHING`,item.user_id,reference('MEM'),'active',expiry,stamp,stamp,...guardArgs]
    );
  }
  if (status === 'Approved' && item.kind === 'Membership renewal') statements.push(
    [`UPDATE memberships SET status='active',expiry=?,updated_at=? WHERE user_id=? AND ${guard}`,expiry,stamp,item.user_id,...guardArgs]
  );
  if (status === 'Approved' && item.kind === 'Profile update') {
    if (details.requested_name) statements.push([`UPDATE users SET name=?,updated_at=? WHERE id=? AND ${guard}`,details.requested_name,stamp,item.user_id,...guardArgs]);
    if (details.requested_category) statements.push([`UPDATE advocates SET category=?,updated_at=? WHERE user_id=? AND ${guard}`,details.requested_category,stamp,item.user_id,...guardArgs]);
  }
  const settings = await getSettings(database);
  const title = 'Application ' + status.toLowerCase();
  const msg = message || settings.notification_review || status + '.';
  const update = updateApplication(user,key,status,msg);
  update[0] = `INSERT INTO application_updates(id,application_id,actor_id,status,message,created_at) SELECT ?,?,?,?,?,? WHERE ${guard}`;
  update.push(...guardArgs);
  const notice = notification(item.user_id,title,`${item.reference} · ${msg}`);
  notice[0] = `INSERT INTO notifications(id,user_id,title,body,created_at) SELECT ?,?,?,?,? WHERE ${guard}`;
  notice.push(...guardArgs);
  const event = audit(user,'Application ' + status.toLowerCase(),item.reference);
  event[0] = `INSERT INTO audit(id,actor_id,action,target,created_at) SELECT ?,?,?,?,? WHERE ${guard}`;
  event.push(...guardArgs);
  const kind = {
    'New membership':'Membership certificate','Membership renewal':'Renewal certificate','No-dues certificate':'No-dues certificate','Identity card':'Identity card'
  }[item.kind];
  if (status === 'Approved' && kind && (isPreview(env) || settings.signatory)) {
    const issued = buildDocument(person,settings,kind,'Approved through application ' + item.reference,item.id);
    statements.push(documentCommand(issued,guard,guardArgs));
    event[3] += ' and document issued';
  }
  const results = await database.batch([...statements,update,notice,event]);
  changed(results[0]);
  sendNotice(env,ctx,person,title,`${item.reference} · ${msg}`);
  return {message:'Application decision saved.'};
}
export async function submitGrievance(database,env,ctx,user,data) {
  requireAdvocate(user);
  const category = choice(clean(data,'category'),grievanceCategories);
  const key = id();
  const ref = reference('GRV');
  const description = await seal(clean(data,'description',5000,true),env,key);
  const file = await stageFile(env,data,user,'grievance',key);
  const message = 'The office received your grievance.';
  await withFile(env,file,() => database.batch([
    ['INSERT INTO grievances(id,user_id,reference,category,description,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',key,user.id,ref,category,description,'Submitted',now(),now()],
    ...file ? [file.command] : [],
    updateGrievance(user,key,'Submitted',message),
    notification(user.id,'Grievance received',ref + ' · ' + message),audit(user,'Grievance submitted',ref)
  ]));
  sendNotice(env,ctx,user,'Grievance received',ref + ' · ' + message);
  return {id:key,reference:ref,message};
}
export async function updateGrievanceRecord(database,env,ctx,user,key,data,review) {
  if (review) requireStaff(user,'grievances'); else requireAdvocate(user);
  const item = await recordOf(database,user,env,'grievance',key);
  const message = clean(data,'message',5000,!review);
  if (!review) {
    expect(['Awaiting information','Resolved','Closed'].includes(item.status),409,'The office has not requested feedback or more information.');
    const file = await stageFile(env,data,user,'grievance',key);
    const status = item.status === 'Awaiting information' ? 'Under review' : item.status;
    await withFile(env,file,() => database.batch([
      ['UPDATE grievances SET status=?,updated_at=? WHERE id=?',status,now(),key],
      ...file ? [file.command] : [],
      updateGrievance(user,key,status,message),
      audit(user,'Advocate replied to grievance',item.reference)
    ]));
    return {message:'Your reply was recorded.'};
  }
  const status = choice(clean(data,'status'),grievanceStatuses);
  const assignee = await assigneeOf(database,data);
  const internal = clean(data,'internal',5000);
  expect(status !== 'Assigned' || assignee,422,'Choose a staff member before assigning a grievance.');
  expect(!['Resolved','Rejected','Awaiting information'].includes(status) || message,422,'Enter a resolution or message for the applicant.');
  const settings = await getSettings(database);
  const update = message || settings.notification_grievance || `Status updated to ${status.toLowerCase()}.`;
  await database.batch([
    ['UPDATE grievances SET status=?,assignee=?,updated_at=? WHERE id=?',status,assignee,now(),key],updateGrievance(user,key,status,update),
    ...internal ? [updateGrievance(user,key,status,internal,true)] : [],
    notification(item.user_id,'Grievance updated',item.reference + ' · ' + update),audit(user,'Grievance ' + status.toLowerCase(),item.reference)
  ]);
  sendNotice(env,ctx,await database.first('SELECT * FROM users WHERE id=?',item.user_id),'Grievance updated',item.reference + ' · ' + update);
  return {message:'Grievance update saved.'};
}
export async function appointment(database,user,data,key) {
  if (!key) {
    requireAdvocate(user);
    const date = dateOnly(clean(data,'requested_date',10,true));
    expect(date >= today(),422,'Choose a date from today onward.');
    const purpose = clean(data,'purpose',2000,true);
    const ref = reference('APT');
    await database.batch([
      ['INSERT INTO appointments(id,user_id,reference,purpose,requested_date,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',id(),user.id,ref,purpose,date,'Requested',now(),now()],
      audit(user,'Appointment requested',ref)
    ]);
    return {reference:ref,message:'Your appointment request was received.'};
  }
  requireStaff(user,'appointments');
  const item = await database.first('SELECT * FROM appointments WHERE id=?',key);
  expect(item,404,'This appointment is unavailable.');
  const status = choice(clean(data,'status'),['Requested','Confirmed','Declined','Completed']);
  const note = clean(data,'note',2000);
  await database.batch([
    ['UPDATE appointments SET status=?,note=?,updated_at=? WHERE id=?',status,note,now(),key],
    notification(item.user_id,'Appointment ' + status.toLowerCase(),item.reference + (note ? ' · ' + note : '')),
    audit(user,'Appointment ' + status.toLowerCase(),item.reference)
  ]);
  return {message:'Appointment updated.'};
}
export function buildDocument(person,settings,kind,note = '',sourceId = null) {
  return {id:id(),uid:person.id,sourceId,number:reference(kind === 'Payment receipt' ? 'RCT' : 'DOC'),token:randomHex(18),kind,note,
    holder:person.name,issuer:settings.name || 'District Court Bar Association',signatory:settings.signatory || '',footer:settings.document_footer || '',created:now()};
}
export function documentCommand(doc,guard = '',args = []) {
  const row = [doc.id,doc.uid,doc.sourceId,doc.number,doc.token,doc.kind,'valid',doc.note,doc.holder,doc.issuer,doc.signatory,doc.footer,doc.created,doc.created];
  const values = guard ? 'SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ' + guard : 'VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)';
  return ['INSERT INTO documents(id,user_id,source_id,number,token,kind,status,note,holder,issuer,signatory,footer,created_at,updated_at) ' + values,...row,...args];
}
export async function issueDocument(database,env,user,data) {
  requireStaff(user,'documents');
  const person = await database.first("SELECT id,name FROM users WHERE id=? AND role='advocate' AND enabled=1",clean(data,'user_id',80,true));
  expect(person,422,'Select an advocate account.');
  const kind = choice(clean(data,'kind'),documentKinds);
  expect(checked(data,'consent'),422,'Confirm authorization before issuing the document.');
  const settings = await getSettings(database);
  expect(isPreview(env) || settings.signatory,409,'Configure an authorized signatory before issuing documents.');
  if (kind !== 'Official letter') expect(await database.first('SELECT user_id FROM memberships WHERE user_id=?',person.id),422,'This document requires a membership record.');
  const item = buildDocument(person,settings,kind,clean(data,'note',2500));
  await database.batch([documentCommand(item),notification(person.id,'Document issued',item.number + ' · ' + kind),audit(user,'Document issued',item.number)]);
  return {message:'Document issued.'};
}
export async function revokeDocument(database,user,key,data) {
  requireStaff(user,'documents');
  const item = await database.first('SELECT * FROM documents WHERE id=?',key);
  expect(item?.status === 'valid',404,'This document is unavailable or already revoked.');
  const reason = clean(data,'reason',1500,true);
  await database.batch([
    ["UPDATE documents SET status='revoked',revoked_reason=?,updated_at=? WHERE id=?",reason,now(),key],
    notification(item.user_id,'Document revoked',item.number + ' · ' + reason),audit(user,'Document revoked',item.number)
  ]);
  return {message:'Document revoked.'};
}
