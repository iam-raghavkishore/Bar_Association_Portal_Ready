import { audit, clean, constantEqual, enc, expect, getSettings, hex, hmac, notification, now, providerEnabled, requireStaff, sendNotice } from './core.js';
import { buildDocument, documentCommand } from './workflows.js';

async function razor(env,path,body) {
  const result = await fetch('https://api.razorpay.com/v1' + path,{
    method:body ? 'POST' : 'GET',
    headers:{Authorization:'Basic ' + btoa(env.RAZORPAY_KEY_ID + ':' + env.RAZORPAY_KEY_SECRET),'Content-Type':'application/json'},
    body:body ? JSON.stringify(body) : undefined
  });
  expect(result.ok,502,'The payment gateway could not complete the request. Check your payment status before trying again.');
  return result.json();
}
function stampEvent(eventKey,record,type) {
  return ['INSERT INTO payment_events(event_key,payment_id,event_type,created_at) VALUES(?,?,?,?)',eventKey,record.id,type,now()];
}
export async function gatewayWebhook(database,env,ctx,request) {
  expect(providerEnabled(env),404,'Payment endpoint unavailable.');
  const reader = request.body?.getReader();
  expect(reader,400,'Request body missing.');
  const chunks = [];
  let length = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 100000) { await reader.cancel(); expect(false,413,'Webhook body too large.'); }
    chunks.push(value);
  }
  const raw = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { raw.set(chunk,offset); offset += chunk.byteLength; }
  const signature = request.headers.get('x-razorpay-signature') || '';
  const actual = hex(await hmac(enc.encode(env.RAZORPAY_WEBHOOK_SECRET),raw));
  expect(constantEqual(signature,actual),401,'Webhook signature is invalid.');
  const eventKey = request.headers.get('x-razorpay-event-id') || actual;
  if (await database.first('SELECT event_key FROM payment_events WHERE event_key=?',eventKey)) return {ok:true};
  let message;
  try { message = JSON.parse(new TextDecoder().decode(raw)); } catch { expect(false,400,'Invalid webhook payload.'); }
  const link = message.payload?.payment_link?.entity;
  const payment = message.payload?.payment?.entity;
  const refund = message.payload?.refund?.entity;
  const event = message.event;
  if (['refund.processed','refund.failed'].includes(event) && refund?.payment_id) {
    const row = await database.first('SELECT * FROM payments WHERE gateway_payment=? AND refund_id=?',refund.payment_id,refund.id);
    if (!row || row.status !== 'refund pending') return {ok:true};
    const next = event === 'refund.processed' ? 'refunded' : 'confirmed';
    await database.batch([stampEvent(eventKey,row,event),
      ['UPDATE payments SET status=?,refund_id=?,updated_at=? WHERE id=? AND status=?',next,next === 'confirmed' ? null : refund.id,now(),row.id,'refund pending'],
      notification(row.user_id,next === 'refunded' ? 'Refund completed' : 'Refund failed',row.reference),
      audit(null,event,row.reference)]);
    return {ok:true};
  }
  if (!link?.id || !['payment_link.paid','payment_link.cancelled','payment_link.expired'].includes(event)) return {ok:true};
  const row = await database.first('SELECT * FROM payments WHERE gateway_link=? OR (reference=? AND status=?)',link.id,link.reference_id || '', 'creating');
  if (!row || !['creating','pending'].includes(row.status)) return {ok:true};
  const remote = await razor(env,'/payment_links/' + encodeURIComponent(link.id));
  expect(remote.reference_id === row.reference && remote.amount === row.amount && remote.currency === 'INR',422,'Gateway record does not match this fee.');
  if (event === 'payment_link.paid') {
    const remotePayment = payment?.id ? await razor(env,'/payments/' + encodeURIComponent(payment.id)) : null;
    expect(remote.status === 'paid' && remote.amount_paid === row.amount && remotePayment?.status === 'captured' &&
      remotePayment.currency === 'INR' && remotePayment.amount === row.amount,422,'Payment confirmation is incomplete.');
    // Confirm the captured payment belongs to the link rather than another payment with the same amount.
    expect(remote.payments?.some((x) => (x.payment_id || x.id) === remotePayment.id),422,'The captured transaction does not belong to this link.');
    const person = await database.first('SELECT * FROM users WHERE id=?',row.user_id);
    const settings = await getSettings(database);
    const receipt = buildDocument(person,settings,'Payment receipt',`Fee: ${row.kind}\nAmount: INR ${(row.amount/100).toFixed(2)}\nTransaction: ${remotePayment.id}`,row.id);
    const guard = "EXISTS (SELECT 1 FROM payments WHERE id=? AND status IN ('creating','pending'))";
    const text = settings.notification_payment || 'Your payment was verified and a receipt is available.';
    await database.batch([stampEvent(eventKey,row,event),documentCommand(receipt,guard,[row.id]),
      ["UPDATE payments SET status='confirmed',gateway_payment=?,gateway_link=?,receipt_id=?,updated_at=? WHERE id=? AND status IN('creating','pending')",remotePayment.id,link.id,receipt.id,now(),row.id],
      notification(row.user_id,'Payment confirmed',row.reference + ' · ' + text),audit(null,'Payment confirmed',row.reference)]);
    sendNotice(env,ctx,person,'Payment confirmed',row.reference + ' · ' + text);
  } else {
    expect(['cancelled','expired'].includes(remote.status),422,'Payment status does not match the gateway record.');
    await database.batch([stampEvent(eventKey,row,event),
      ["UPDATE payments SET status='failed',updated_at=? WHERE id=? AND status IN('pending','creating')",now(),row.id],
      notification(row.user_id,'Payment link ' + remote.status,row.reference),audit(null,event,row.reference)]);
  }
  return {ok:true};
}
export async function requestRefund(database,env,user,key,data) {
  requireStaff(user,'payments');
  expect(providerEnabled(env),503,'Refunds are awaiting gateway configuration.');
  const reason = clean(data,'reason',500,true);
  const row = await database.first("UPDATE payments SET status='refund pending',updated_at=? WHERE id=? AND status='confirmed' AND gateway_payment IS NOT NULL RETURNING *",now(),key);
  expect(row,409,'Only a verified and unrefunded payment can be refunded.');
  const result = await razor(env,'/payments/' + encodeURIComponent(row.gateway_payment) + '/refund',{amount:row.amount,notes:{reference:row.reference,reason}});
  expect(result?.id && result.payment_id === row.gateway_payment && result.amount === row.amount,502,'Refund status is pending reconciliation.');
  await database.batch([['UPDATE payments SET refund_id=?,status=?,updated_at=? WHERE id=?',result.id,result.status === 'processed' ? 'refunded' : 'refund pending',now(),key],
    audit(user,'Refund requested',row.reference),notification(row.user_id,'Refund requested',row.reference)]);
  return {message:'Refund request recorded.'};
}
