import { audit, checked, clean, expect, httpsUrl, now, requireAdvocate, requireUser, settingCommand } from './core.js';

export const touchMember = (id,date = now()) => [
  'UPDATE users SET member_updated_at=MAX(COALESCE(member_updated_at,created_at),?) WHERE id=?',date,id
];

export function requireMemberAdmin(user) {
  expect(requireUser(user).role === 'superadmin',403,'This action requires a Super Administrator.');
}

async function memberAccount(database,key) {
  const account = await database.first("SELECT id,name FROM users WHERE id=? AND role='advocate' AND id NOT LIKE 'preview-%'",key);
  expect(account,404,'This member account is unavailable.');
  return account;
}

export async function memberIndex(database,user,query,inbox = false) {
  requireMemberAdmin(user);
  const date = query.get('before') || '9999';
  const key = query.get('key') || '';
  const rows = inbox
    ? await database.all(`SELECT u.id,u.name,t.last_message_at AS activity FROM member_threads t JOIN users u ON u.id=t.member_id
        WHERE (t.last_message_at,t.member_id)<(?,?) ORDER BY t.last_message_at DESC,t.member_id DESC LIMIT 51`,date,key)
    : await database.all(`SELECT id,name,email,enabled,member_updated_at AS activity FROM users
        WHERE role='advocate' AND id NOT LIKE 'preview-%' AND (member_updated_at,id)<(?,?)
        ORDER BY member_updated_at DESC,id DESC LIMIT 51`,date,key);
  const more = rows.length > 50;
  if (more) rows.pop();
  return {rows,next:more ? {before:rows.at(-1).activity,key:rows.at(-1).id} : null};
}

export async function setMemberStatus(database,user,key,data) {
  requireMemberAdmin(user);
  await memberAccount(database,key);
  const enabled = checked(data,'enabled') ? 1 : 0;
  await database.batch([
    ['UPDATE users SET enabled=?,updated_at=? WHERE id=?',enabled,now(),key],
    ...enabled ? [] : [['DELETE FROM sessions WHERE user_id=?',key],['DELETE FROM challenges WHERE user_id=?',key]],
    audit(user,enabled ? 'Member account resumed' : 'Member account paused',key)
  ]);
  return {message:enabled ? 'Member account resumed.' : 'Member account paused.'};
}

export async function memberChat(database,user,key,query,data) {
  const admin = Boolean(key);
  let member;
  if (admin) {
    requireMemberAdmin(user);
    member = await memberAccount(database,key);
  } else {
    requireAdvocate(user);
    member = user;
  }
  if (data) {
    const date = now();
    const body = clean(data,'message',2000,true);
    await database.batch([
      ['INSERT INTO member_threads(member_id,last_message_at) VALUES(?,?) ON CONFLICT(member_id) DO UPDATE SET last_message_at=MAX(last_message_at,excluded.last_message_at)',member.id,date],
      ['INSERT INTO member_messages(member_id,from_admin,body,created_at) VALUES(?,?,?,?)',member.id,Number(admin),body,date],
      ...admin ? [] : [touchMember(member.id,date)]
    ]);
    return {message:'Message sent.'};
  }
  const raw = query.get('before');
  const before = raw === null ? Number.MAX_SAFE_INTEGER : Number(raw);
  expect(Number.isSafeInteger(before) && before > 0,422,'Invalid message page.');
  const rows = await database.all('SELECT sequence,from_admin,body,created_at FROM member_messages WHERE member_id=? AND sequence<? ORDER BY sequence DESC LIMIT 51',member.id,before);
  const more = rows.length > 50;
  if (more) rows.pop();
  return {name:member.name,older:more ? rows.at(-1).sequence : null,rows:rows.reverse()};
}

export async function memberPaymentLink(database,user,data,admin = false) {
  if (admin) requireMemberAdmin(user);
  else requireAdvocate(user);
  if (!data) {
    const row = await database.first("SELECT value FROM settings WHERE key='member_checkout_url'");
    return {url:row?.value || ''};
  }
  const url = httpsUrl(clean(data,'url',1000));
  await database.batch([settingCommand('member_checkout_url',url),audit(user,'Member payment link updated','Payments')]);
  return {message:'Payment link settings saved.'};
}
