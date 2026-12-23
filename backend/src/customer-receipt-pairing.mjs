import {digestReceiptCode} from './customer-receipt-claims.mjs'
import {readJsonObject} from './http-input.mjs'
import {canPerformWorkAreaWrite} from './work-assignments.mjs'

const codePattern=/^[0-9a-f]{32}$/
const receiptPattern=/^[A-Za-z0-9._:-]{1,100}$/
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{
  'content-type':'application/json; charset=utf-8','cache-control':'private, no-store, max-age=0',
  'x-content-type-options':'nosniff','referrer-policy':'no-referrer'
}})
const unavailable=()=>json({error:'customer_receipts_unavailable'},503)
const randomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
async function oneCompany(db) {
  const rows=(await db.prepare('SELECT id,status FROM companies LIMIT 2').all()).results
  return rows?.length===1 && rows[0].status==='ACTIVE' ? rows[0].id : null
}

// Customer creates a rotating, short-lived pairing code. No phone/identity input.
export async function handleCustomerReceiptPairing(request,env,identity) {
  if(request.method!=='POST') return json({error:'method_not_allowed'},405)
  if(new URL(request.url).search) return json({error:'invalid_request'},400)
  const parsed=await readJsonObject(request,128)
  if(parsed.error) return json({error:parsed.error},parsed.status)
  if(Object.keys(parsed.value).length!==0) return json({error:'invalid_request'},400)
  if(env.CLIENT_RECEIPT_HISTORY_ENABLED!=='true') return unavailable()
  if(!identity?.userId || identity.emailVerified!==true) return json({error:'verification_required'},403)
  try {
    const response=await env.OID.fetch(new Request('https://oid/auth/client/onboarding/status',{
      headers:{authorization:request.headers.get('authorization')||'',accept:'application/json'},
      signal:AbortSignal.timeout(8000)
    }))
    if(!response.ok) return unavailable()
    const proof=await response.json()
    if(proof?.ok!==true || proof.user_id!==identity.userId || proof.ready!==true ||
      proof.email_verified!==true || proof.phone_verified!==true) return json({error:'verification_required'},403)
    const company=await oneCompany(env.DB)
    if(!company) return unavailable()
    const code=randomCode()
    const hash=await digestReceiptCode(code)
    await env.DB.prepare(`INSERT INTO customer_receipt_pairings(company_id,identity_subject,token_digest,expires_at)
      VALUES(?1,?2,?3,datetime('now','+5 minutes'))
      ON CONFLICT(company_id,identity_subject) DO UPDATE SET token_digest=excluded.token_digest,expires_at=excluded.expires_at`)
      .bind(company,identity.userId,hash).run()
    return json({code,expiresInSeconds:300},201)
  } catch {return unavailable()}
}

// Receipts are generated from an existing completed sale, not from user-supplied amounts.
// Existing issued receipts win; this never modifies a sale, ledger, payment, or cash record.
async function retailReceipt(db,company,branch,number,actor){
  const id=crypto.randomUUID()
  const verificationHash=await digestReceiptCode(randomCode())
  await db.prepare(`INSERT INTO issued_receipts(id,company_id,branch_id,receipt_number,receipt_kind,source_type,source_id,
      currency,total_amount,receipt_snapshot_json,verification_token_hash,idempotency_key,issued_by)
      SELECT ?1,s.company_id,s.branch_id,s.receipt_number,'RETAIL_SALE','SALE',s.id,s.currency,s.total_amount,
      json_object('receiptNumber',s.receipt_number,'currency',s.currency,'totalAmountUGX',s.total_amount),
      ?2,'retail-source:'||s.id,?3
      FROM sales s WHERE s.company_id=?4 AND s.branch_id=?5 AND s.receipt_number=?6 AND s.status='COMPLETED'
      ON CONFLICT DO NOTHING`).bind(id,verificationHash,actor,company,branch,number).run()
}
export async function handleStaffReceiptPairing(request,env,identity,membership,context) {
  if(request.method!=='POST') return json({error:'method_not_allowed'},405)
  if(env.CLIENT_RECEIPT_HISTORY_ENABLED!=='true') return unavailable()
  if(!identity?.userId || identity.emailVerified!==true || membership?.status!=='ACTIVE' ||
     membership.company_status!=='ACTIVE' || !context.scopedBranchId) return json({error:'staff_branch_required'},403)
  const company=context.companyId,branch=context.scopedBranchId
  const parsed=await readJsonObject(request,1024)
  if(parsed.error) return json({error:parsed.error},parsed.status)
  const {receiptNumber,code,confirmed}=parsed.value
  if(Object.keys(parsed.value).some(k=>!['receiptNumber','code','confirmed'].includes(k)) ||
     typeof receiptNumber!=='string' || !receiptPattern.test(receiptNumber) ||
     typeof code!=='string' || !codePattern.test(code) || confirmed!==true) return json({error:'invalid_request'},400)
  try {
    if(await oneCompany(env.DB)!==company) return unavailable()
    const activeBranch=await env.DB.prepare("SELECT id FROM branches WHERE company_id=?1 AND id=?2 AND status='ACTIVE'").bind(company,branch).first()
    if(!activeBranch) return json({error:'staff_branch_required'},403)
    const hash=await digestReceiptCode(code)
    // Do not create anything if the customer proof is invalid or expired.
    const proof=await env.DB.prepare(`SELECT 1 AS valid FROM customer_receipt_pairings p WHERE p.company_id=?1 AND p.token_digest=?2
      AND datetime(p.expires_at)>CURRENT_TIMESTAMP AND NOT EXISTS(SELECT 1 FROM customer_receipt_claims c WHERE c.token_digest=p.token_digest)`)
      .bind(company,hash).first()
    if(!proof) return json({error:'receipt_pairing_unavailable'},409)
    let receipt=await env.DB.prepare("SELECT id,receipt_kind FROM issued_receipts WHERE company_id=?1 AND branch_id=?2 AND receipt_number=?3").bind(company,branch,receiptNumber).first()
    const area=await context.requireArea(receipt?.receipt_kind==='AGENCY_SERVICE'?'MOBILE_MONEY':'RETAIL')
    if(!area.ok || (!context.privileged && !canPerformWorkAreaWrite(area.assignment))) return json({error:'receipt_pairing_forbidden'},403)
    if(!receipt){
      await retailReceipt(env.DB,company,branch,receiptNumber,identity.userId)
      receipt=await env.DB.prepare("SELECT id,receipt_kind FROM issued_receipts WHERE company_id=?1 AND branch_id=?2 AND receipt_number=?3 AND receipt_kind='RETAIL_SALE'").bind(company,branch,receiptNumber).first()
    }
    if(!receipt) return json({error:'receipt_pairing_unavailable'},409)
    // Atomic insert + schema trigger bind only to the customer who generated the code.
    // A unique digest and unique live receipt claim prevent both forms of replay.
    const claim=await env.DB.prepare(`INSERT INTO customer_receipt_claims(id,company_id,receipt_id,token_digest,created_by,expires_at,
       claim_origin,intended_identity_subject)
      SELECT ?1,r.company_id,r.id,p.token_digest,?2,p.expires_at,'PAIRING',p.identity_subject
      FROM issued_receipts r JOIN customer_claim_eligible_receipts e ON e.company_id=r.company_id AND e.id=r.id
      JOIN customer_receipt_pairings p ON p.company_id=r.company_id
      WHERE r.company_id=?3 AND r.branch_id=?4 AND r.id=?5 AND p.token_digest=?6 AND datetime(p.expires_at)>CURRENT_TIMESTAMP
      ON CONFLICT DO NOTHING RETURNING id`).bind(crypto.randomUUID(),identity.userId,company,branch,receipt.id,hash).first()
    return claim?.id ? json({linked:true},201) : json({error:'receipt_pairing_unavailable'},409)
  }catch{return unavailable()}
}
