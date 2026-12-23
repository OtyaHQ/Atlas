// Private checkout attribution. A phone is only routing input, never a login or a claim token.
const subjectPattern=/^[A-Za-z0-9._:-]{1,128}$/
export function normalizeReceiptPhone(value) {
  if(typeof value!=='string'||value.length>32||!/^\+?[0-9 -]+$/.test(value))return null;
  const digits=value.replace(/[ -]/g,'');
  const normalized=/^0[0-9]{9}$/.test(digits)?'+256'+digits.slice(1):/^256[0-9]{9}$/.test(digits)?'+'+digits:digits;
  return /^\+256[0-9]{9}$/.test(normalized)?normalized:null;
}
async function serviceToken(env) {
  try{
    const raw=typeof env.CLIENT_RECEIPT_SERVICE_TOKEN==='string'?env.CLIENT_RECEIPT_SERVICE_TOKEN:await env.CLIENT_RECEIPT_SERVICE_TOKEN?.get?.();
    return typeof raw==='string'&&raw.length>=32&&raw.length<=512?raw:'';
  }catch{return ''}
}
export async function prepareReceiptRouting(env,phone) {
  if(!phone)return {fingerprint:null,token:''};
  const token=await serviceToken(env);
  // No unhashed phone, subject or reusable routing credential enters idempotency storage.
  // Even when disabled, a phone request is distinct from a guest request.
  if(!token)return {fingerprint:'receipt-requested-no-service',token:''};
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(token),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const digest=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(JSON.stringify(['atlas-receipt-routing-v1',phone])));
  return {fingerprint:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),token};
}
export async function resolveReceiptRecipient(request,env,identity,context,phone,routing) {
  if(!phone || env.CLIENT_AUTOMATIC_RECEIPTS_ENABLED!=='true' || !routing.token ||
    identity.emailVerified!==true || !subjectPattern.test(context.scopedBranchId??'') || !env.OID?.fetch)return null;
  try {
    // An uninstalled optional schema must never interfere with a legitimate sale.
    const ready=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='customer_receipt_owners'").first();
    if(!ready)return null;
    const response=await env.OID.fetch(new Request('https://oid/internal/atlas/receipt-recipient',{
      method:'POST',headers:{authorization:request.headers.get('authorization')||'',
        'content-type':'application/json','accept':'application/json','x-otya-service':'atlas-receipts',
        'x-otya-service-token':routing.token},
      body:JSON.stringify({phone_number:phone,branch_id:context.scopedBranchId}),signal:AbortSignal.timeout(4000)
    }));
    if(!response.ok)return null;
    const proof=await response.json();
    return proof?.ok===true&&typeof proof.recipient_subject==='string'&&subjectPattern.test(proof.recipient_subject)?proof.recipient_subject:null;
  }catch{return null}
}
// Called inside the financial batch, after issuance. No post-hoc reassignment or phone storage.
export function receiptOwnerStatement(db,{companyId,receiptId,subject,actorId}) {
  return db.prepare(`INSERT INTO customer_receipt_owners(company_id,receipt_id,identity_subject,assigned_by)
    VALUES (?1,?2,?3,?4)`).bind(companyId,receiptId,subject,actorId);
}
