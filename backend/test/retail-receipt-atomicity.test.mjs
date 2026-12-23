import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { handleCustomerReceiptHistory } from "../src/customer-receipt-history.mjs";
import { handleRetailWriteRoutes } from "../src/retail-operations.mjs";

function isolatedDatabase() {
  const sql = new DatabaseSync(":memory:");
  sql.exec("PRAGMA foreign_keys=ON");
  sql.exec(readFileSync(new URL("../schema/bootstrap.sql", import.meta.url), "utf8"));
  const migrations = new URL("../schema/migrations/", import.meta.url);
  for (const file of readdirSync(migrations).filter(f => f.endsWith(".sql")).sort()) {
    sql.exec(readFileSync(new URL(file, migrations), "utf8"));
  }
  sql.exec(`
    INSERT INTO companies(id,slug,display_name) VALUES ('co','otya','Otya');
    UPDATE companies SET status='ACTIVE' WHERE id='co';
    INSERT INTO branches(id,company_id,branch_code,name) VALUES ('br','co','MAIN','Main');
    INSERT INTO ledger_accounts(id,company_id,account_code,name,account_type,normal_balance)
      VALUES ('cash','co','1000','Drawer','ASSET','DEBIT'),
        ('inventory','co','1200','Inventory','ASSET','DEBIT'),
        ('revenue','co','4000','Revenue','INCOME','CREDIT'),
        ('cost','co','5000','Cost','EXPENSE','DEBIT');
    INSERT INTO cash_accounts(id,company_id,branch_id,ledger_account_id,account_type,account_code,display_name,work_area)
      VALUES ('drawer','co','br','cash','CASH_DRAWER','D1','Retail drawer','RETAIL');
    INSERT INTO cash_sessions(id,company_id,branch_id,cash_account_id,opened_by,opening_amount,expected_closing_amount,status)
      VALUES ('session','co','br','drawer','staff',10000,10000,'OPEN');
    INSERT INTO inventory_locations(id,company_id,branch_id,code,name) VALUES ('loc','co','br','MAIN','Shop stock');
    INSERT INTO products(id,company_id,sku,name,cost_amount,selling_amount)
      VALUES ('p','co','TEST-001','Synthetic product',250,1000);
    INSERT INTO stock_movements(id,company_id,product_id,location_id,movement_type,quantity_delta,quantity_after,unit_cost_amount,reference_type,reference_id,idempotency_key,actor_id,reason)
      VALUES ('stock','co','p','loc','OPENING',10,10,250,'OPENING_STOCK','stock','seed-stock','staff','Synthetic stock');
  `);
  const DB = {
    prepare(query) {
      return {
        async first() { return sql.prepare(query).get() ?? null; },
        async all() { return {results:sql.prepare(query).all()}; },
        bind(...params) {
          const statement = sql.prepare(query);
          const bound = Object.fromEntries(params.map((value, i) => [String(i + 1), value]));
          return {
            async first() { return statement.get(bound) ?? null; },
            async all() { return { results: statement.all(bound) }; },
            run() { return statement.run(bound); },
          };
        },
      };
    },
    async batch(statements) {
      sql.exec("BEGIN");
      try {
        const results = statements.map(statement => statement.run());
        sql.exec("COMMIT");
        return results;
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return { sql, DB };
}
const identity = { userId: "staff", emailVerified: true };
const membership = { role_key: "OWNER" };
const context = {
  companyId: "co", scopedBranchId: "br", privileged: true, requestId: "synthetic-test",
  async requireArea() { return {}; },
};
function saleRequest(quantity = 2, extra = {}) {
  return new Request("https://atlas.invalid/v1/sales", {
    method: "POST",
    headers: { "authorization": "Bearer staff-test", "content-type": "application/json", "idempotency-key": "synthetic-sale-idempotency" },
    body: JSON.stringify({ paymentMethod: "CASH", cashSessionId: "session",
      items: [{ productId: "p", quantity, unitPriceAmount: 1 }],
      totalAmount: 1, receiptNumber: "client-forgery", user_id: "untrusted-customer", ...extra }),
  });
}
const count = (sql, table) => sql.prepare("SELECT count(*) AS n FROM " + table).get().n;

test("completed cash sale issues one immutable receipt with server-priced lines and no claim code", async () => {
  const { sql, DB } = isolatedDatabase();
  try {
    const response = await handleRetailWriteRoutes(saleRequest(), { DB }, identity, membership, context);
    const body = await response.json();
    assert.equal(response.status, 201, JSON.stringify(body));
    const receipt = sql.prepare("SELECT * FROM issued_receipts").get();
    assert.equal(receipt.id, body.data.issuedReceiptId);
    assert.equal(receipt.source_id, body.data.id);
    assert.equal(receipt.receipt_number, body.data.receiptNumber);
    assert.equal(receipt.total_amount, 2000);
    assert.equal(receipt.issue_status, "ISSUED");
    assert.equal(receipt.customer_display_name, null);
    assert.equal(receipt.customer_contact_last4, null);
    const snapshot = JSON.parse(receipt.receipt_snapshot_json);
    assert.deepEqual(snapshot, {
      version: 1, receiptNumber: body.data.receiptNumber, currency: "UGX", paymentMethod: "CASH",
      subtotalAmount: 2000, discountAmount: 0, taxAmount: 0, totalAmount: 2000,
      lines: [{ name: "Synthetic product", quantity: 2, unitPriceAmount: 1000,
        discountAmount: 0, lineTotalAmount: 2000 }],
    });
    assert.match(receipt.verification_token_hash, /^[a-f0-9]{64}$/);
    assert.ok(!JSON.stringify(body).includes(receipt.verification_token_hash));
    assert.equal(sql.prepare("SELECT event_type FROM receipt_events").get().event_type, "ISSUED");
    assert.equal(sql.prepare("SELECT status FROM journal_entries").get().status, "POSTED");
    assert.equal(sql.prepare("SELECT expected_closing_amount FROM cash_sessions").get().expected_closing_amount, 12000);
    assert.equal(sql.prepare("SELECT sum(quantity_delta) AS n FROM stock_movements").get().n, 8);
    assert.throws(() => sql.prepare("UPDATE issued_receipts SET total_amount=1").run(), /RECEIPT_IMMUTABLE/);
    assert.throws(() => sql.prepare("DELETE FROM issued_receipts").run(), /RECEIPTS_ARE_RETAINED/);
    // Changing catalogue price cannot affect historical receipt.
    sql.exec("UPDATE products SET selling_amount=5000");
    const retry = await handleRetailWriteRoutes(saleRequest(), { DB }, identity, membership, context);
    const replay = await retry.json();
    assert.equal(retry.status, 201);
    assert.equal(replay.idempotentReplay, true);
    assert.equal(replay.data.issuedReceiptId, receipt.id);
    assert.equal(count(sql, "sales"), 1);
    assert.equal(count(sql, "issued_receipts"), 1);
    assert.equal(count(sql, "receipt_events"), 1);
    const conflict = await handleRetailWriteRoutes(saleRequest(3), { DB }, identity, membership, context);
    assert.equal(conflict.status, 409);
    assert.equal(count(sql, "sales"), 1);
    assert.equal(sql.prepare("PRAGMA foreign_key_check").all().length, 0);
  } finally { sql.close(); }
});

test("receipt failure rolls back the entire sale and permits a safe retry", async () => {
  const { sql, DB } = isolatedDatabase();
  try {
    sql.exec("CREATE TRIGGER simulated_receipt_failure BEFORE INSERT ON issued_receipts BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END");
    const failed = await handleRetailWriteRoutes(saleRequest(), { DB }, identity, membership, context);
    assert.equal(failed.status, 500);
    for (const table of ["sales", "sale_lines", "sale_payments", "payment_intents", "journal_entries",
      "journal_lines", "issued_receipts", "receipt_events", "idempotency_records", "audit_events"]) {
      assert.equal(count(sql, table), 0, table);
    }
    assert.equal(count(sql, "stock_movements"), 1);
    assert.equal(sql.prepare("SELECT expected_closing_amount FROM cash_sessions").get().expected_closing_amount, 10000);
    sql.exec("DROP TRIGGER simulated_receipt_failure");
    assert.equal((await handleRetailWriteRoutes(saleRequest(), { DB }, identity, membership, context)).status, 201);
    assert.equal(count(sql, "issued_receipts"), 1);
  } finally { sql.close(); }
});

const optedIn = {customerPhone:"0700000001",customerReceiptRequested:true};
function automaticEnv(DB, resolve) {
  return { DB, CLIENT_AUTOMATIC_RECEIPTS_ENABLED:"true", CLIENT_RECEIPT_HISTORY_ENABLED:"true",
    CLIENT_RECEIPT_SERVICE_TOKEN:"synthetic-secret-not-for-production-1234567890",
    OID:{fetch:resolve}};
}
test("verified phone routes automatically and atomically; no receipt code, subject or raw phone leaks", async () => {
  const {sql, DB}=isolatedDatabase();
  try {
    let calls=0, verified="oid-customer";
    const env=automaticEnv(DB,async request=>{
      if(new URL(request.url).pathname==="/internal/atlas/receipt-recipient"){
        calls++;
        assert.equal(request.headers.get("authorization"),"Bearer staff-test");
        assert.equal(request.headers.get("x-otya-service-token"),env.CLIENT_RECEIPT_SERVICE_TOKEN);
        assert.deepEqual(await request.json(),{phone_number:"+256700000001",branch_id:"br"});
        return Response.json({ok:true,recipient_subject:"oid-customer"});
      }
      return Response.json({ok:true,user_id:verified,ready:true,email_verified:true,phone_verified:true});
    });
    const response=await handleRetailWriteRoutes(saleRequest(2,optedIn),env,identity,membership,context);
    assert.equal(response.status,201,await response.clone().text());
    const result=await response.json();
    const owner=sql.prepare("SELECT * FROM customer_receipt_owners").get();
    assert.equal(owner.identity_subject,"oid-customer");
    assert.equal(owner.receipt_id,result.data.issuedReceiptId);
    assert.equal(owner.assigned_by,"staff");
    for(const leak of ["oid-customer","0700000001","+256700000001",env.CLIENT_RECEIPT_SERVICE_TOKEN]){
      assert.ok(!JSON.stringify(result).includes(leak));
      assert.ok(!JSON.stringify(sql.prepare("SELECT * FROM idempotency_records").all()).includes(leak));
      assert.ok(!JSON.stringify(sql.prepare("SELECT * FROM audit_events").all()).includes(leak));
    }
    assert.throws(()=>sql.exec("UPDATE customer_receipt_owners SET identity_subject='other'"),/OWNER_IMMUTABLE/);
    assert.throws(()=>sql.exec("DELETE FROM customer_receipt_owners"),/OWNER_RETAINED/);
    const again=await handleRetailWriteRoutes(saleRequest(2,optedIn),env,identity,membership,context);
    assert.equal(again.status,201);
    assert.equal((await again.json()).idempotentReplay,true);
    assert.equal(calls,1);
    assert.equal((await handleRetailWriteRoutes(saleRequest(2,{...optedIn,customerPhone:"0700000002"}),env,identity,membership,context)).status,409);
    assert.equal((await handleRetailWriteRoutes(saleRequest(2,optedIn),env,{...identity,userId:"other"},membership,context)).status,409);
    const req=new Request("https://atlas/v1/client/receipts",{headers:{authorization:"Bearer customer-test"}});
    const history=await handleCustomerReceiptHistory(req,env,{userId:verified,emailVerified:true});
    assert.equal(history.status,200);
    assert.match(history.headers.get("cache-control"),/no-store/);
    assert.equal((await history.json()).data[0].amountUGX,2000);
    verified="unrelated";
    assert.deepEqual(await (await handleCustomerReceiptHistory(req,env,{userId:verified,emailVerified:true})).json(),{data:[],hasMore:false});
    assert.equal((await handleCustomerReceiptHistory(req,env,{userId:"oid-customer",emailVerified:true})).status,403);
    assert.equal(count(sql,"sales"),1);
  } finally {sql.close();}
});
test("guest, disabled, missing match and service outage permit a real sale but never incorrectly link one", async () => {
  for(const scenario of ["guest","disabled","unmatched","outage"]){
    const {sql,DB}=isolatedDatabase();
    try{
      const env=automaticEnv(DB,async()=>{
        if(scenario==="outage")throw Error("offline");
        return Response.json({ok:true,recipient_subject:null});
      });
      if(scenario==="disabled")env.CLIENT_AUTOMATIC_RECEIPTS_ENABLED="false";
      const result=await handleRetailWriteRoutes(saleRequest(2,scenario==="guest"?{}:optedIn),env,identity,membership,context);
      assert.equal(result.status,201,scenario);
      assert.equal(count(sql,"issued_receipts"),1);
      assert.equal(count(sql,"customer_receipt_owners"),0);
    }finally{sql.close()}
  }
});
test("invalid or forged recipient selection is not a sale", async()=>{
 const {sql,DB}=isolatedDatabase();
 try{
  for(const extra of [{customerPhone:"0700000001"},{...optedIn,customerPhone:"wrong"},{...optedIn,recipientSubject:"forged"}]){
   assert.equal((await handleRetailWriteRoutes(saleRequest(2,extra),{DB},identity,membership,context)).status,400);
  }
  assert.equal(count(sql,"sales"),0);
 }finally{sql.close()}
});
test("ownership write failure rolls back money and receipt together",async()=>{
 const {sql,DB}=isolatedDatabase();
 try{
   sql.exec("CREATE TRIGGER fail_owner BEFORE INSERT ON customer_receipt_owners BEGIN SELECT RAISE(ABORT,'test failure'); END");
   const env=automaticEnv(DB,async()=>Response.json({ok:true,recipient_subject:"oid-customer"}));
   assert.equal((await handleRetailWriteRoutes(saleRequest(2,optedIn),env,identity,membership,context)).status,500);
   for(const table of ["sales","issued_receipts","journal_entries","idempotency_records","customer_receipt_owners"])assert.equal(count(sql,table),0,table);
 }finally{sql.close()}
});

test("cashier price confirmation cannot override server price or silently record a changed total",async()=>{
 const {sql,DB}=isolatedDatabase();
 try{
  const stale=await handleRetailWriteRoutes(saleRequest(2,{expectedTotalAmount:1900}),{DB},identity,membership,context);
  assert.equal(stale.status,409);
  assert.equal((await stale.json()).error,"sale_price_changed");
  assert.equal(count(sql,"sales"),0);
  assert.equal(count(sql,"issued_receipts"),0);
  const accepted=await handleRetailWriteRoutes(saleRequest(2,{expectedTotalAmount:2000}),{DB},identity,membership,context);
  assert.equal(accepted.status,201);
  assert.equal((await accepted.json()).data.totalAmount,2000);
  const conflict=await handleRetailWriteRoutes(saleRequest(2,{expectedTotalAmount:1900}),{DB},identity,membership,context);
  assert.equal(conflict.status,409);
  assert.equal(count(sql,"sales"),1);
 }finally{sql.close()}
});
