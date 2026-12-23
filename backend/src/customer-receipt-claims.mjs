// Server-only helpers for an opt-in receipt handoff. Not exposed as routes.
// Callers must independently authorize staff branch scope, and obtain customer
// identity/verification facts from OID (never from submitted JSON).
const validId = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 128
const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
export async function digestReceiptCode(token) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('otya-receipt-claim-v1:'+token))))
}
export async function issueReceiptClaim(db, { companyId, receiptId, staff, intendedCustomer = null }) {
  if (!validId(companyId) || !validId(receiptId) || !validId(staff?.userId) ||
      staff?.canIssueReceiptClaim !== true || !validId(staff?.branchId)) return null
  // An intended recipient is optional only for a guest handoff. A bound
  // recipient must come from independently confirmed checkout context.
  if (intendedCustomer !== null && (!validId(intendedCustomer.userId) ||
      intendedCustomer.emailVerified !== true || intendedCustomer.phoneVerified !== true ||
      intendedCustomer.checkoutVerified !== true)) return null
  const token = hex(crypto.getRandomValues(new Uint8Array(32)))
  const tokenDigest = await digestReceiptCode(token)
  const claimId = crypto.randomUUID()
  const result = await db.prepare(
    "INSERT INTO customer_receipt_claims(id,company_id,receipt_id,token_digest,created_by,expires_at,intended_identity_subject) SELECT ?1,r.company_id,r.id,?2,?3,datetime('now','+15 minutes'),?7 FROM issued_receipts r JOIN customer_claim_eligible_receipts e ON e.company_id=r.company_id AND e.id=r.id WHERE r.company_id=?4 AND r.id=?5 AND r.branch_id=?6 ON CONFLICT DO NOTHING RETURNING id"
  ).bind(claimId,tokenDigest,staff.userId,companyId,receiptId,staff.branchId,intendedCustomer?.userId ?? null).first()
  // Token is returned once ONLY to the issuing staff handoff flow; never log it.
  return result?.id === claimId ? { claimId, token } : null
}
export async function redeemReceiptClaim(db, { companyId, token, customer }) {
  if (!validId(companyId) || !validId(customer?.userId) || customer.emailVerified !== true ||
      customer.phoneVerified !== true || typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return null
  const tokenDigest=await digestReceiptCode(token)
  // The eligibility predicate is rechecked after issuance; one atomic update
  // consumes the proof. A receipt number, name, or phone last four is not proof.
  const row=await db.prepare(
    "UPDATE customer_receipt_claims SET status='CLAIMED',claimed_identity_subject=?1,claimed_at=CURRENT_TIMESTAMP WHERE company_id=?2 AND token_digest=?3 AND status='PENDING' AND (intended_identity_subject IS NULL OR intended_identity_subject=?1) AND datetime(expires_at)>CURRENT_TIMESTAMP AND EXISTS(SELECT 1 FROM customer_claim_eligible_receipts e WHERE e.company_id=customer_receipt_claims.company_id AND e.id=customer_receipt_claims.receipt_id) RETURNING receipt_id"
  ).bind(customer.userId,companyId,tokenDigest).first()
  return row?.receipt_id ? { receiptId: row.receipt_id } : null
}

// Staff may cancel an unused handoff, never overwrite a claimed association.
export async function cancelReceiptClaim(db, {companyId, claimId, staff}) {
  if (!validId(companyId) || !validId(claimId) || !validId(staff?.userId) ||
      staff?.canIssueReceiptClaim !== true || !validId(staff?.branchId)) return false
  const row=await db.prepare(
    "UPDATE customer_receipt_claims SET status='CANCELLED',cancelled_by=?1,cancelled_at=CURRENT_TIMESTAMP WHERE company_id=?2 AND id=?3 AND status='PENDING' AND EXISTS(SELECT 1 FROM issued_receipts r WHERE r.company_id=customer_receipt_claims.company_id AND r.id=customer_receipt_claims.receipt_id AND r.branch_id=?4) RETURNING id"
  ).bind(staff.userId,companyId,claimId,staff.branchId).first()
  return row?.id===claimId
}
// Never infer ownership from phone matches or return another customer's record.
// The caller supplies a freshly verified OID identity, not a request body value.
export async function listClaimedReceiptReferences(db, {companyId, customer}) {
  if (!validId(companyId) || !validId(customer?.userId) ||
      customer.emailVerified !== true || customer.phoneVerified !== true) return []
  const result=await db.prepare(
    "SELECT r.id AS receiptId,r.issue_status AS receiptStatus,c.claimed_at AS claimedAt FROM customer_receipt_claims c JOIN issued_receipts r ON r.company_id=c.company_id AND r.id=c.receipt_id WHERE c.company_id=?1 AND c.claimed_identity_subject=?2 AND c.status='CLAIMED' ORDER BY c.claimed_at DESC,r.id LIMIT 100"
  ).bind(companyId,customer.userId).all()
  return result.results || []
}
