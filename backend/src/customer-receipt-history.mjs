// A customer read model of Otya-issued receipts, never a wallet-history API.
// Called only after OID access-token verification. Disabled until rollout.
const respond = (body, status=200) => new Response(JSON.stringify(body), {
  status, headers: {'content-type':'application/json; charset=utf-8','cache-control':'private, no-store, max-age=0','x-content-type-options':'nosniff'}
})
const unavailable = () => respond({error:'customer_receipts_unavailable'},503)
export async function handleCustomerReceiptHistory(request, env, identity) {
  if (request.method !== 'GET') return respond({error:'method_not_allowed'},405)
  if (new URL(request.url).search) return respond({error:'invalid_request'},400)
  if (env.CLIENT_RECEIPT_HISTORY_ENABLED !== 'true') return unavailable()
  if (!identity?.userId || identity.emailVerified !== true) return respond({error:'verification_required'},403)
  if (!env.OID?.fetch || !env.DB) return unavailable()
  try {
    const status = await env.OID.fetch(new Request('https://oid/auth/client/onboarding/status',{
      headers:{authorization:request.headers.get('authorization') || '',accept:'application/json'},
      signal:AbortSignal.timeout(8000)
    }))
    if (!status.ok) return unavailable()
    const proof = await status.json()
    if (proof?.ok !== true || proof.user_id !== identity.userId ||
        proof.ready !== true || proof.email_verified !== true || proof.phone_verified !== true) {
      return respond({error:'verification_required'},403)
    }
    // Never select a company from request headers, query, or body.
    const companies = (await env.DB.prepare("SELECT id,status FROM companies LIMIT 2").all()).results
    if (companies?.length !== 1 || companies[0].status !== 'ACTIVE') return unavailable()
    const rows = (await env.DB.prepare(`
      SELECT r.receipt_number AS receiptNumber,r.receipt_kind AS kind,r.total_amount AS amountUGX,
        r.currency,r.issued_at AS issuedAt,r.issue_status AS receiptStatus,
        CASE WHEN r.source_type='PROVIDER_TRANSACTION_RECORD' THEN t.provider_status ELSE NULL END AS agencyStatus
      FROM customer_receipt_claims c
      JOIN issued_receipts r ON r.company_id=c.company_id AND r.id=c.receipt_id
      JOIN customer_otya_receipt_sources o ON o.company_id=r.company_id AND o.id=r.id
      LEFT JOIN provider_transaction_records t ON r.source_type='PROVIDER_TRANSACTION_RECORD' AND t.company_id=r.company_id AND t.id=r.source_id
      WHERE c.company_id=?1 AND c.claimed_identity_subject=?2 AND c.status='CLAIMED'
      ORDER BY r.issued_at DESC,r.id DESC LIMIT 101
    `).bind(companies[0].id,identity.userId).all()).results
    if (!Array.isArray(rows)) return unavailable()
    return respond({data:rows.slice(0,100),hasMore:rows.length>100})
  } catch {
    // No error details, receipt IDs, phone numbers or provider secrets in logs.
    return unavailable()
  }
}
