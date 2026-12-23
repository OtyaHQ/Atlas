import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {issueReceiptClaim,redeemReceiptClaim,cancelReceiptClaim,listClaimedReceiptReferences} from '../src/customer-receipt-claims.mjs'
const source=readFileSync(new URL('../schema/proposed/customer_receipt_claims.sql',import.meta.url),'utf8')
function fixture(){
  const sql=new DatabaseSync(':memory:')
  sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE sales(company_id TEXT,id TEXT,branch_id TEXT,status TEXT); CREATE TABLE issued_receipts(company_id TEXT,id TEXT,branch_id TEXT,issue_status TEXT,source_type TEXT,source_id TEXT,provider_status_at_issue TEXT,evidence_level_at_issue TEXT,PRIMARY KEY(company_id,id)); INSERT INTO sales VALUES ('company','sale','branch','COMPLETED'); INSERT INTO issued_receipts VALUES ('company','retail','branch','ISSUED','SALE','sale',NULL,NULL),('company','pending','branch','ISSUED','PROVIDER_TRANSACTION_RECORD','provider','PENDING','STAFF_REPORTED'),('company','verified','branch','ISSUED','PROVIDER_TRANSACTION_RECORD','provider','SUCCEEDED','PROVIDER_FEED');")
  sql.exec(source)
  const db={prepare(query){let args=[];return {bind(...values){args=values;return this},async first(){return sql.prepare(query).get(...args)??null},async all(){return {results:sql.prepare(query).all(...args)}}}}}
  return {sql,db}
}
const staff={userId:'staff',branchId:'branch',canIssueReceiptClaim:true}
const customer={userId:'oid-customer',emailVerified:true,phoneVerified:true}
test('guest sale stays unlabeled until opt-in claim; proof is unique and one-use',async()=>{
 const {sql,db}=fixture()
 try{
  assert.equal(sql.prepare('SELECT count(*) n FROM customer_receipt_claims').get().n,0)
  const claim=await issueReceiptClaim(db,{companyId:'company',receiptId:'retail',staff})
  assert.match(claim.token,/^[0-9a-f]{64}$/)
  assert.equal(await issueReceiptClaim(db,{companyId:'company',receiptId:'retail',staff}),null)
  assert.equal(await redeemReceiptClaim(db,{companyId:'company',token:'0001',customer}),null)
  assert.equal(await redeemReceiptClaim(db,{companyId:'other',token:claim.token,customer}),null)
  assert.equal(await redeemReceiptClaim(db,{companyId:'company',token:claim.token,customer:{...customer,phoneVerified:false}}),null)
  assert.deepEqual(await redeemReceiptClaim(db,{companyId:'company',token:claim.token,customer}),{receiptId:'retail'})
  assert.equal(await redeemReceiptClaim(db,{companyId:'company',token:claim.token,customer:{...customer,userId:'other'}}),null)
  const row=sql.prepare('SELECT * FROM customer_receipt_claims').get()
  assert.equal(row.claimed_identity_subject,customer.userId)
  assert.equal((await listClaimedReceiptReferences(db,{companyId:'company',customer}))[0].receiptId,'retail')
  assert.deepEqual(await listClaimedReceiptReferences(db,{companyId:'company',customer:{...customer,userId:'other'}}),[])
  assert.equal(await cancelReceiptClaim(db,{companyId:'company',claimId:claim.claimId,staff}),false)
  assert.notEqual(row.token_digest,claim.token)
  assert.throws(()=>sql.exec("UPDATE customer_receipt_claims SET claimed_identity_subject='other'"),/CLAIM_IMMUTABLE/)
  assert.throws(()=>sql.exec('DELETE FROM customer_receipt_claims'),/HISTORY_RETAINED/)
  assert.equal(sql.prepare('SELECT count(*) n FROM issued_receipts').get().n,3)
 }finally{sql.close()}
})
test('branch, permission, provider finality and void guards deny invalid claims',async()=>{
 const {sql,db}=fixture()
 try{
  assert.equal(await issueReceiptClaim(db,{companyId:'company',receiptId:'retail',staff:{...staff,branchId:'other'}}),null)
  assert.equal(await issueReceiptClaim(db,{companyId:'company',receiptId:'retail',staff:{...staff,canIssueReceiptClaim:false}}),null)
  assert.equal(await issueReceiptClaim(db,{companyId:'company',receiptId:'pending',staff}),null)
  const claim=await issueReceiptClaim(db,{companyId:'company',receiptId:'verified',staff})
  assert.ok(claim)
  sql.exec("UPDATE issued_receipts SET issue_status='VOIDED' WHERE id='verified'")
  assert.equal(await redeemReceiptClaim(db,{companyId:'company',token:claim.token,customer}),null)
 }finally{sql.close()}
})
test('cancel unused handoff and issue a replacement without changing receipt or granting old proof',async()=>{
 const {sql,db}=fixture()
 try{
  const claim=await issueReceiptClaim(db,{companyId:'company',receiptId:'retail',staff})
  assert.equal(await cancelReceiptClaim(db,{companyId:'company',claimId:claim.claimId,staff:{...staff,branchId:'other'}}),false)
  assert.equal(await cancelReceiptClaim(db,{companyId:'company',claimId:claim.claimId,staff}),true)
  const replacement=await issueReceiptClaim(db,{companyId:'company',receiptId:'retail',staff})
  assert.ok(replacement)
  assert.equal(await redeemReceiptClaim(db,{companyId:'company',token:claim.token,customer}),null)
  assert.deepEqual(await redeemReceiptClaim(db,{companyId:'company',token:replacement.token,customer}),{receiptId:'retail'})
  assert.equal(sql.prepare('SELECT count(*) n FROM customer_receipt_claims').get().n,2)
 }finally{sql.close()}
})
test('additive claim proposal fits complete reviewed Atlas schema without rewriting records or migration ledger',()=>{
 const sql=new DatabaseSync(':memory:')
 try{
  const root=new URL('../schema/',import.meta.url)
  sql.exec(readFileSync(new URL('bootstrap.sql',root),'utf8'))
  for(const file of readdirSync(new URL('migrations/',root)).filter(file=>file.endsWith('.sql')).sort()) {
   sql.exec(readFileSync(new URL('migrations/'+file,root),'utf8'))
  }
  sql.exec("INSERT INTO companies(id,slug,display_name) VALUES('legacy-company','legacy-company','Synthetic company'); INSERT INTO customers(id,company_id,customer_ref,display_name,phone_e164) VALUES('legacy-customer','legacy-company','legacy-ref','Synthetic customer','+256700000001')")
  const before=sql.prepare('SELECT * FROM customers').all()
  const history=sql.prepare('SELECT * FROM opoint_schema_migrations ORDER BY version').all()
  sql.exec(source)
  assert.deepEqual(sql.prepare('SELECT * FROM customers').all(),before)
  assert.deepEqual(sql.prepare('SELECT * FROM opoint_schema_migrations ORDER BY version').all(),history)
  assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[])
 }finally{sql.close()}
})
test('registered checkout handoff is bound to verified customer even if token is copied',async()=>{
 const {sql,db}=fixture()
 try{
  assert.equal(await issueReceiptClaim(db,{companyId:'company',receiptId:'retail',staff,intendedCustomer:customer}),null)
  const claim=await issueReceiptClaim(db,{companyId:'company',receiptId:'retail',staff,intendedCustomer:{...customer,checkoutVerified:true}})
  assert.ok(claim)
  assert.equal(await redeemReceiptClaim(db,{companyId:'company',token:claim.token,customer:{...customer,userId:'other'}}),null)
  assert.throws(()=>sql.exec("UPDATE customer_receipt_claims SET status='CLAIMED',claimed_identity_subject='other',claimed_at=CURRENT_TIMESTAMP"),/CLAIM_RECIPIENT_MISMATCH/)
  assert.deepEqual(await redeemReceiptClaim(db,{companyId:'company',token:claim.token,customer}),{receiptId:'retail'})
 }finally{sql.close()}
})
