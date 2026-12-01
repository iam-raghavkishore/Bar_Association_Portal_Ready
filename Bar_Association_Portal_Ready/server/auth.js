import { requireMemberAdmin } from './members.js';
import { audit, checked, choice, clean, constantEqual, delivery, digest, emailOf, expect, id, isPreview, now, otpKey, passwordHash, passwordOf, phoneOf, plus, randomHex, requireAdvocate, seal, totp, unseal, userView, valueOf } from './core.js';

const SESSION_HOURS = 10;
const sessionToken = (request) => request.headers.get('cookie')?.match(/(?:^|;\s*)bar_session=([a-f0-9]{64})(?:;|$)/)?.[1] || '';
function cookie(request,token,maxAge) {
  const secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  return `bar_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}
export async function getUser(database,request) {
  const token = sessionToken(request);
  if (!token) return null;
  const user = await database.first('SELECT u.id,u.name,u.email,u.phone,u.role,u.email_verified,u.phone_verified FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires_at>? AND u.enabled=1',await digest(token),now());
  if (!user || user.id.startsWith('preview-')) return null;
  return userView(database,user);
}
async function createSession(database,request,user) {
  const token = randomHex(32);
  const prior = sessionToken(request);
  const operations = [
    ['DELETE FROM sessions WHERE expires_at<=?',now()],
    ['INSERT INTO sessions(token,user_id,expires_at) SELECT ?,id,? FROM users WHERE id=? AND password=? AND enabled=1',await digest(token),plus(SESSION_HOURS * 3600000),user.id,user.password],
    audit(user,'Signed in','Account')
  ];
  if (prior) operations.unshift(['DELETE FROM sessions WHERE token=?',await digest(prior)]);
  const writes = await database.batch(operations);
  expect(writes[prior ? 2 : 1]?.meta?.changes,401,'The account changed. Sign in again.');
  return {user:await userView(database,user),cookie:cookie(request,token,SESSION_HOURS * 3600)};
}
export async function rate(database,request,key,maximum = 10,identifier = '',seconds = 900) {
  const address = request.headers.get('cf-connecting-ip') || request.headers.get('x-portal-ip') || 'local';
  const bucket = Math.floor(Date.now() / (seconds * 1000));
  const hash = await digest([key,address,identifier.toLowerCase()].join('|'));
  const entry = await database.first('INSERT INTO rate_limits(key,window,attempts) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window=excluded.window THEN attempts+1 ELSE 1 END,window=excluded.window RETURNING attempts',hash,bucket);
  expect(entry && entry.attempts <= maximum,429,'Too many requests. Please try again later.');
}
function unique(error) { return /unique constraint|SQLITE_CONSTRAINT_UNIQUE/i.test(error.message); }
export async function createMemberAccount(database,env,actor,data) {
  requireMemberAdmin(actor);
  const name = clean(data,'name',120,true);
  const email = emailOf(data);
  const phone = phoneOf(data);
  const password = await passwordHash(passwordOf(data),env);
  const key = id();
  const date = now();
  try {
    await database.batch([
      ["INSERT INTO users(id,name,email,phone,password,role,created_at,updated_at,member_updated_at) VALUES(?,?,?,?,?,'advocate',?,?,?)",key,name,email,phone,password,date,date,date],
      ['INSERT INTO advocates(user_id,updated_at) VALUES(?,?)',key,date],
      audit(actor,'Member account created',key)
    ]);
  } catch (error) {
    if (unique(error)) expect(false,409,'This email is already registered.');
    throw error;
  }
  return {message:'Member account created.',id:key,email};
}

export async function changeMemberPassword(database,request,env,user,data) {
  requireAdvocate(user);
  await rate(database,request,'member-password',8,user.id);
  const row = await database.first('SELECT password FROM users WHERE id=? AND enabled=1',user.id);
  const raw = valueOf(data,'current_password');
  expect(typeof raw === 'string' && raw.length <= 128 && row && constantEqual(await passwordHash(raw,env,row.password.split(':')[1]),row.password),422,'The current password is incorrect.');
  const next = await passwordHash(passwordOf(data),env);
  const token = await digest(sessionToken(request));
  const date = now();
  const match = 'EXISTS (SELECT 1 FROM users WHERE id=? AND enabled=1 AND password=?)';
  const writes = await database.batch([
    [`DELETE FROM sessions WHERE user_id=? AND token<>? AND ${match}`,user.id,token,user.id,row.password],
    [`DELETE FROM challenges WHERE user_id=? AND kind='recovery' AND ${match}`,user.id,user.id,row.password],
    ['UPDATE users SET password=?,updated_at=?,member_updated_at=MAX(COALESCE(member_updated_at,created_at),?) WHERE id=? AND enabled=1 AND password=?',next,date,date,user.id,row.password]
  ]);
  expect(writes[2]?.meta?.changes,409,'The account changed. Sign in and try again.');
  return {message:'Password updated. Other sessions were signed out.'};
}
async function validateOtp(user,code,env) {
  if (!user?.otp || !/^\d{6}$/.test(code)) return 0;
  const current = Math.floor(Date.now() / 30000);
  const seed = await unseal(user.otp,env,user.id);
  for (const interval of [current,current-1,current+1]) {
    if (interval > user.last_otp && constantEqual(code,await totp(seed,interval))) return interval;
  }
  return 0;
}
export async function signIn(database,request,env,data) {
  const office = checked(data,'office');
  const login = office ? emailOf(data) : clean(data,'login',254).toLowerCase() || emailOf(data);
  const isId = !office && /^[0-9a-f-]{36}$/.test(login);
  await rate(database,request,'login-network',300);
  const raw = valueOf(data,'password');
  const password = typeof raw === 'string' && raw.length <= 128 ? raw : '';
  const user = await database.first(isId ? "SELECT * FROM users WHERE id=? AND role='advocate'" : 'SELECT * FROM users WHERE email=? COLLATE NOCASE',login);
  await rate(database,request,'login-identity',8,user?.id || login);
  const hash = await passwordHash(password,env,user?.password?.split(':')[1] || '0'.repeat(32));
  expect(user?.enabled && !user.id.startsWith('preview-') && constantEqual(hash,user.password),401,'Email, password or authenticator code is incorrect.');
  const isOffice = user.role !== 'advocate';
  expect(isOffice === office,401,'Use the sign-in page for your account type.');
  // if (isOffice) {
  //   const interval = await validateOtp(user,clean(data,'otp',6),env);
  //   expect(interval,401,'Email, password or authenticator code is incorrect.');
  //   const applied = await database.first('UPDATE users SET last_otp=? WHERE id=? AND last_otp<? RETURNING id',interval,user.id,interval);
  //   expect(applied,401,'This authenticator code was already used. Wait for the next code.');
  // }
  return createSession(database,request,user);
}
export async function signOut(database,request,user) {
  const token = sessionToken(request);
  if (token) await database.batch([['DELETE FROM sessions WHERE token=?',await digest(token)],audit(user,'Signed out','Account')]);
  return {message:'Signed out.',cookie:cookie(request,'',0)};
}
function challengeCommand(user,kind,token,expiry) {
  return ['INSERT INTO challenges(token,user_id,kind,expires_at) VALUES(?,?,?,?) ON CONFLICT(user_id,kind) DO UPDATE SET token=excluded.token,expires_at=excluded.expires_at',token,user.id,kind,expiry];
}
export async function recovery(database,request,env,data) {
  const email = emailOf(data);
  await rate(database,request,'recovery-network',12);
  await rate(database,request,'recovery',3,email);
  const result = {message:'If the account is eligible, a password reset link will be sent.'};
  const user = await database.first("SELECT * FROM users WHERE email=? AND enabled=1 AND role='advocate'",email);
  if (!user || user.id.startsWith('preview-') || (isPreview(env) && env.TEST_PREVIEW_RECOVERY !== true)) return result;
  const token = randomHex(24);
  const operation = challengeCommand(user,'recovery',await digest(token),plus(30 * 60000));
  await database.run(...operation);
  if (isPreview(env)) return {...result,preview_token:token};
  const url = (env.PORTAL_ORIGIN || new URL(request.url).origin) + '/#/reset?token=' + token;
  await delivery(env,'email',user.email,'Password reset link','Use this link within 30 minutes to reset your password: ' + url);
  return result;
}
export async function reset(database,request,env,data) {
  await rate(database,request,'reset',12);
  const hash = await digest(clean(data,'token',100,true));
  const challenge = await database.first("SELECT user_id FROM challenges WHERE token=? AND kind='recovery' AND expires_at>?",hash,now());
  expect(challenge,422,'The password reset link has expired or is invalid.');
  const password = await passwordHash(passwordOf(data),env);
  const statements = [
    ["UPDATE users SET password=?,updated_at=?,member_updated_at=MAX(COALESCE(member_updated_at,created_at),?) WHERE id=? AND enabled=1 AND role='advocate' AND EXISTS (SELECT 1 FROM challenges WHERE token=? AND expires_at>?)",password,now(),now(),challenge.user_id,hash,now()],
    ['DELETE FROM sessions WHERE user_id=? AND EXISTS (SELECT 1 FROM challenges WHERE token=?)',challenge.user_id,hash],
    ['DELETE FROM challenges WHERE token=?',hash],
    audit({id:challenge.user_id},'Password reset',challenge.user_id)
  ];
  const results = await database.batch(statements);
  expect(results[0]?.meta?.changes,409,'The reset link was already used.');
  return {message:'Password updated.'};
}
export async function staffAccount(database,env,actor,data,bootstrap = false) {
  const name = clean(data,'name',120,true);
  const email = emailOf(data);
  const role = bootstrap ? 'superadmin' : choice(clean(data,'role'),['president','secretary','staff','superadmin']);
  const userId = id();
  const seed = otpKey();
  const password = await passwordHash(passwordOf(data),env);
  const encrypted = await seal(seed,env,userId);
  const sql = bootstrap
    ? "INSERT INTO users(id,name,email,password,role,otp,created_at,updated_at) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM users WHERE role='superadmin' AND id NOT LIKE 'preview-%')"
    : 'INSERT INTO users(id,name,email,password,role,otp,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)';
  try {
    const writes = await database.batch([
      [sql,userId,name,email,password,role,encrypted,now(),now()],
      audit(actor,'Office account created',userId)
    ]);
    expect(writes[0]?.meta?.changes,409,'An administrator account is already configured.');
  } catch (error) {
    if (unique(error)) expect(false,409,'This email address is already in use.');
    throw error;
  }
  return {message:'Office account created.',authenticator_key:seed};
}

export async function adminMemberPassword(database,env,actor,key,data) {
  requireMemberAdmin(actor);
  const row = await database.first("SELECT id FROM users WHERE id=? AND role='advocate' AND id NOT LIKE 'preview-%'",key);
  expect(row,404,'This member account is unavailable.');
  const password = await passwordHash(passwordOf(data),env);
  await database.batch([
    ['UPDATE users SET password=?,updated_at=? WHERE id=?',password,now(),key],
    ['DELETE FROM sessions WHERE user_id=?',key],
    ['DELETE FROM challenges WHERE user_id=?',key],
    audit(actor,'Temporary member password set',key)
  ]);
  return {message:'Temporary password set. Existing sessions were signed out.'};
}
