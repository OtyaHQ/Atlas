import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {handleOperationalRoutes} from "../src/operations-controls.mjs";
import {handleRetailWriteRoutes} from "../src/retail-operations.mjs";

function fixture(){
 const sql=new DatabaseSync(":memory:");sql.exec("PRAGMA foreign_keys=ON");
 sql.exec(readFileSync(new URL("../schema/bootstrap.sql",import.meta.url),"utf8"));
 for(const path of readdirSync(new URL("../schema/migrations/",import.meta.url)).filter(x=>x.endsWith(".sql")).sort())sql.exec(readFileSync(new URL("../schema/migrations/"+path,import.meta.url),"utf8"));
 sql.exec(`
 INSERT INTO companies(id,slug,display_name,status) VALUES ('co','otya','Otya','ACTIVE');
 INSERT INTO branches(id,company_id,branch_code,name) VALUES ('a','co','A','Branch A'),('b','co','B','Branch B');
 INSERT INTO staff_memberships(id,company_id,branch_id,identity_subject,display_name,role_key,status) VALUES
 ('m1','co',NULL,'owner','Owner','OWNER','ACTIVE'),('m2','co',NULL,'admin','Admin','ADMIN','ACTIVE'),
 ('m3','co','a','accountant','Accountant','ACCOUNTANT','ACTIVE'),('m4','co','a','auditor','Auditor','AUDITOR','ACTIVE'),
 ('m5','co','a','cashier','Cashier','CASHIER','ACTIVE'),('m6','co','a','manager','Manager','MANAGER','ACTIVE');
 INSERT INTO staff_work_assignments(id,company_id,staff_membership_id,branch_id,work_area,duty_role,idempotency_key,request_fingerprint,reason,created_by)
 VALUES ('wa1','co','m5','a','RETAIL','OPERATOR','wa-key1','hash','Test role','owner'),
 ('wa2','co','m6','a','RETAIL','SUPERVISOR','wa-key2','hash','Test role','owner');
 INSERT INTO ledger_accounts(id,company_id,account_code,name,account_type,normal_balance) VALUES ('ca','co','1000','Cash','ASSET','DEBIT');
 INSERT INTO cash_accounts(id,company_id,branch_id,ledger_account_id,account_type,account_code,display_name,work_area)
 VALUES ('drawer','co','a','ca','CASH_DRAWER','D','Drawer','RETAIL');
 INSERT INTO cash_sessions(id,company_id,branch_id,cash_account_id,opened_by,opening_amount,expected_closing_amount,status) VALUES ('session','co','a','drawer','cashier',1200,1200,'OPEN');
 INSERT INTO inventory_locations(id,company_id,branch_id,code,name) VALUES ('la','co','a','LA','A store'),('lb','co','b','LB','B store');
 INSERT INTO products(id,company_id,sku,name,cost_amount,selling_amount,reorder_level) VALUES ('p','co','P','Test product',250,1000,3);
 INSERT INTO stock_movements(id,company_id,product_id,location_id,movement_type,quantity_delta,quantity_after,unit_cost_amount,idempotency_key,actor_id,reason)
 VALUES ('opening','co','p','la','OPENING',10,10,250,'open-stock','owner','Seed stock');
 `);
 const DB={prepare(query){return {bind(...params){const stmt=sql.prepare(query);const bound=Object.fromEntries(params.map((x,i)=>[String(i+1),x]));return{
 async first(){return stmt.get(bound)??null},async all(){return {results:stmt.all(bound)}},
 run(){return /^SELECT/i.test(query)?{results:stmt.all(bound)}:{meta:stmt.run(bound)}}
 }},async first(){return sql.prepare(query).get()??null},async all(){return {results:sql.prepare(query).all()}}}},async batch(statements){sql.exec("BEGIN");try{const out=statements.map(s=>s.run());sql.exec("COMMIT");return out}catch(e){sql.exec("ROLLBACK");throw e}}};
 const membership=(user)=>{const record=sql.prepare("SELECT * FROM staff_memberships WHERE identity_subject=?").get(user);return {...record,company_status:"ACTIVE"}};
 async function call(path,user="owner",body,key="operation-key-001",branch="a"){
  const request=new Request("https://atlas.invalid/v1/operations/"+path+(branch?"?branchId="+branch:""),{method:body?"POST":"GET",headers:{"content-type":"application/json","idempotency-key":key},...(body?{body:JSON.stringify(body)}:{})});
  return handleOperationalRoutes(request,{DB},{userId:user,emailVerified:true},membership(user),new URL(request.url),"test");
 }
 async function cash(action,user,body,key){
   const req=new Request("https://atlas.invalid/v1/cash/sessions/session/"+action,{method:"POST",headers:{"content-type":"application/json","idempotency-key":key},body:JSON.stringify(body)});
   const member=membership(user);return handleRetailWriteRoutes(req,{DB},{userId:user,emailVerified:true},member,{companyId:"co",scopedBranchId:"a",privileged:["OWNER","ADMIN"].includes(member.role_key),requestId:"test",async requireArea(){return {assignment:{status:"ACTIVE",duty_role:user==="cashier"?"OPERATOR":"SUPERVISOR"}}}});
 }
 return {sql,DB,call,cash};
}
const total=(db,table)=>db.prepare("SELECT count(*) AS n FROM "+table).get().n;
const expense={categoryCode:"RENT",description:"Synthetic rent expense",amountUGX:5000};
test("expense records are not payments, must be independent reviewed, immutable and idempotent",async()=>{
 const f=fixture();try{
 const create=await f.call("expenses","accountant",expense);
 assert.equal(create.status,201,await create.clone().text());const id=(await create.json()).data.id;
 assert.equal((await f.call("expenses","accountant",expense)).status,201);
 assert.equal((await f.call("expenses","owner",expense)).status,409);
 assert.equal((await f.call("expenses","accountant",{...expense,amountUGX:5001})).status,409);
 assert.equal((await f.call("expenses","auditor",expense)).status,403);
 assert.equal((await f.call("expenses/"+id+"/review","accountant",{decision:"APPROVED",reason:"Review"},"review-key")).status,403);
 assert.equal((await f.call("expenses/"+id+"/review","owner",{decision:"APPROVED",reason:"Verified evidence"},"review-key","b")).status,404);
 const approve=await f.call("expenses/"+id+"/review","owner",{decision:"APPROVED",reason:"Verified evidence"},"review-key");
 assert.equal(approve.status,200,await approve.clone().text());assert.equal((await approve.json()).data.paymentExecuted,false);
 const retry=await f.call("expenses/"+id+"/review","owner",{decision:"APPROVED",reason:"Verified evidence"},"review-key");
 assert.equal((await retry.json()).idempotentReplay,true);
 assert.equal((await f.call("expenses/"+id+"/review","admin",{decision:"VOIDED",reason:"Other decision"},"other-key")).status,409);
 assert.equal(total(f.sql,"business_expenses"),1);assert.equal(total(f.sql,"expense_review_events"),1);assert.equal(total(f.sql,"audit_events"),2);
 assert.equal(total(f.sql,"payment_intents"),0);assert.equal(total(f.sql,"journal_entries"),0);
 assert.throws(()=>f.sql.exec("UPDATE business_expenses SET amount=1"),/immutable/);
 assert.throws(()=>f.sql.exec("DELETE FROM expense_review_events"),/retained/);
 }finally{f.sql.close()}
});
test("owner cannot approve own expense; owner/admin separate approval remains mandatory",async()=>{
 const f=fixture();try{
 const response=await f.call("expenses","owner",expense);const {data:{id}}=await response.json();
 assert.equal((await f.call("expenses/"+id+"/review","owner",{decision:"APPROVED",reason:"Self approve"},"review-key")).status,403);
 assert.equal((await f.call("expenses/"+id+"/review","admin",{decision:"VOIDED",reason:"Invalid invoice"},"review-key")).status,200);
 assert.equal(f.sql.prepare("SELECT status FROM business_expenses").get().status,"VOIDED");
 }finally{f.sql.close()}
});
test("stock transfer is exact paired movement, authorize managers only via owner/admin, retry safe",async()=>{
 const f=fixture();const transfer={sourceLocationId:"la",destinationLocationId:"lb",productId:"p",quantity:4,confirmed:true,reason:"Physical handoff verified"};
 try{
 assert.equal((await f.call("stock-transfer","manager",transfer,"transfer-key",null)).status,403);
 assert.equal((await f.call("stock-transfer","owner",{...transfer,quantity:11},"transfer-key",null)).status,409);
 assert.equal((await f.call("stock-transfer","owner",{...transfer,confirmed:false},"transfer-key",null)).status,400);
 const r=await f.call("stock-transfer","owner",transfer,"transfer-key",null);assert.equal(r.status,201,await r.clone().text());
 assert.equal((await f.call("stock-transfer","owner",transfer,"transfer-key",null)).status,201);
 assert.equal((await f.call("stock-transfer","owner",{...transfer,quantity:3},"transfer-key",null)).status,409);
 assert.deepEqual(f.sql.prepare("SELECT location_id AS location,SUM(quantity_delta) AS balance FROM stock_movements GROUP BY location_id ORDER BY location_id").all().map(x=>({...x})),[{location:"la",balance:6},{location:"lb",balance:4}]);
 assert.equal(total(f.sql,"stock_movements"),3);assert.equal(total(f.sql,"audit_events"),1);assert.equal(total(f.sql,"journal_entries"),0);
 }finally{f.sql.close()}
});
test("transfer destination failure rolls back source and audit",async()=>{
 const f=fixture();try{
 f.sql.exec("CREATE TRIGGER simulated_fail BEFORE INSERT ON stock_movements WHEN NEW.movement_type='TRANSFER_IN' BEGIN SELECT RAISE(ABORT,'test failure'); END");
 const r=await f.call("stock-transfer","owner",{sourceLocationId:"la",destinationLocationId:"lb",productId:"p",quantity:4,confirmed:true,reason:"Physical handoff verified"},"transfer-key",null);
 assert.equal(r.status,409);assert.equal(total(f.sql,"stock_movements"),1);assert.equal(total(f.sql,"audit_events"),0);assert.equal(total(f.sql,"idempotency_records"),0);
 }finally{f.sql.close()}
});
test("actual cash session requires distinct reviewer, actor-bound replay, exact audited state",async()=>{
 const f=fixture();try{
 let r=await f.cash("submit","cashier",{countedClosingAmount:1200,reason:"Count checked"},"cash-submit-key");
 assert.equal(r.status,200,await r.clone().text());
 assert.equal((await f.cash("submit","cashier",{countedClosingAmount:1200,reason:"Count checked"},"cash-submit-key")).status,200);
 assert.equal((await f.cash("submit","owner",{countedClosingAmount:1200,reason:"Count checked"},"cash-submit-key")).status,409);
 assert.equal((await f.cash("review","cashier",{action:"approve",reason:"Own count"},"review-key")).status,403);
 r=await f.cash("review","manager",{action:"approve",reason:"Count independently verified"},"review-key");assert.equal(r.status,200,await r.clone().text());
 assert.equal((await f.cash("review","manager",{action:"approve",reason:"Count independently verified"},"review-key")).status,200);
 assert.equal((await f.cash("review","owner",{action:"dispute",reason:"Other result"},"review-other")).status,409);
 assert.equal(total(f.sql,"cash_session_control_events"),2);
 assert.equal(total(f.sql,"audit_events"),2);
 assert.equal(f.sql.prepare("SELECT status FROM cash_sessions").get().status,"CLOSED");
 }finally{f.sql.close()}
});
test("owner who opened or submitted cash may not review own count, discrepancy stays visible",async()=>{
 const f=fixture();try{
 f.sql.exec("UPDATE cash_sessions SET opened_by='owner'");
 assert.equal((await f.cash("submit","owner",{countedClosingAmount:1100,reason:"Count checked"},"cash-submit-key")).status,200);
 assert.equal((await f.cash("review","owner",{action:"dispute",reason:"Own count"},"review-key")).status,403);
 assert.equal((await f.cash("review","admin",{action:"approve",reason:"Wrong balance"},"review-key")).status,409);
 assert.equal((await f.cash("review","admin",{action:"dispute",reason:"Investigate missing cash"},"review-key")).status,200);
 assert.equal((await f.cash("review","owner",{action:"resolve",reason:"Own count"},"resolution-key")).status,403);
 assert.equal(f.sql.prepare("SELECT difference_amount FROM cash_sessions").get().difference_amount,-100);
 }finally{f.sql.close()}
});
test("risk dashboard is actual branch-scoped data and missing schema never reports clean",async()=>{
 const f=fixture();try{
 await f.call("expenses","owner",expense,"expense-a","a");
 await f.call("expenses","owner",{...expense,amountUGX:7500},"expense-b","b");
 const r=await f.call("risk","accountant",undefined,"risk-key",null);assert.equal(r.status,200,await r.clone().text());
 const data=(await r.json()).data;assert.equal(data.scope.branchId,"a");
 assert.equal(data.signals.find(x=>x.code==="expense_review").amountUGX,5000);
 assert.equal(data.signals.find(x=>x.code==="low_stock").count,0);
 assert.equal((await f.call("risk","accountant",undefined,"risk-key","b")).status,403);
 assert.equal((await f.call("risk","cashier",undefined,"risk-key",null)).status,403);
 const company=await f.call("risk","owner",undefined,"risk-key",null);assert.equal((await company.json()).data.signals.find(x=>x.code==="expense_review").amountUGX,12500);
 }finally{f.sql.close()}
});
test("concurrent independent reviews cannot both return committed results",async()=>{
 const f=fixture();try{
 assert.equal((await f.cash("submit","cashier",{countedClosingAmount:1200,reason:"Count checked"},"cash-submit-key")).status,200);
 const responses=await Promise.all([
  f.cash("review","owner",{action:"approve",reason:"Owner check"},"review-owner"),
  f.cash("review","admin",{action:"dispute",reason:"Admin check"},"review-admin")
 ]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 assert.equal(total(f.sql,"cash_session_control_events"),2);
 assert.equal(total(f.sql,"audit_events"),2);
 }finally{f.sql.close()}
});
test("risk snapshot failure is unavailable, not a clean bill of health",async()=>{
 const f=fixture();try{
 f.sql.exec("DROP TABLE provider_transaction_records");
 const r=await f.call("risk","owner",undefined,"risk-key",null);
 assert.equal(r.status,503);
 assert.equal((await r.json()).error,"operations_unavailable");
 }finally{f.sql.close()}
});
test("private synthetic rehearsal reaches the canonical operations backend and real SQLite fixture",async()=>{
 const {default:staging}=await import("../src/staging-entrypoint.mjs");
 const f=fixture();try{
 f.sql.exec("UPDATE companies SET slug='staging-fixture-ops'; UPDATE staff_memberships SET email=identity_subject||'@example.test',identity_subject='oid-fixture-'||identity_subject");
 const env={DB:f.DB,ENVIRONMENT:"staging",PAYMENT_EXECUTION_ENABLED:"false",PROVIDER_EXECUTION_ENABLED:"false",AI_ENABLED:"false",PHONE_VERIFICATION_ENABLED:"false",ACCOUNT_EVENT_EMAIL_ENABLED:"false",OID_STAGING_ACCESS_TOKEN:"synthetic-staging-token-not-a-real-secret",STAGING_OPERATIONS_REHEARSAL_ENABLED:"true",STAGING_REHEARSAL_COMPANY_ID:"co",OID:{async fetch(req){assert.equal(req.headers.get("x-oid-staging-token"),env.OID_STAGING_ACCESS_TOKEN);return Response.json({ok:true,user_id:"oid-fixture-owner",email:"owner@example.test",email_verified:true})}}};
 const request=new Request("https://stage/v1/operations/expenses?companyId=co&branchId=a",{method:"POST",headers:{authorization:"Bearer synthetic-owner","content-type":"application/json","idempotency-key":"stage-expense-001"},body:JSON.stringify(expense)});
 const response=await staging.fetch(request,env);
 assert.equal(response.status,201,await response.clone().text());
 const risk=await staging.fetch(new Request("https://stage/v1/operations/risk?companyId=co&branchId=a",{headers:{authorization:"Bearer synthetic-owner"}}),env);
 assert.equal(risk.status,200,await risk.clone().text());assert.equal((await risk.json()).data.signals.find(x=>x.code==="expense_review").amountUGX,5000);
 assert.equal(total(f.sql,"payment_intents"),0);
 }finally{f.sql.close()}
});
