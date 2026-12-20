import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleQuicktellerStagingWebhook as handle } from "../src/quickteller-webhook.mjs";
const secret = "synthetic-fixture-secret-not-a-real-credential";
const data = { event:"TRANSACTION.COMPLETED", uuid:"fixture123", timestamp:1700000000000, data:{ responseCode:"00", merchantCustomerName:"synthetic customer" } };
const sign = raw => createHmac("sha512", secret).update(raw).digest("hex");
function req(raw=JSON.stringify(data), signature=sign(raw), method="POST") {
  return new Request("https://staging.invalid/v1/webhooks/quickteller", { method, headers:{"content-type":"application/json","x-interswitch-signature":signature}, ...(method==="POST"?{body:raw}:{}) });
}
function fixture() {
  const rows = new Map();
  const env={ENVIRONMENT:"staging",QUICKTELLER_WEBHOOK_MONITORING_ENABLED:"true",PAYMENT_EXECUTION_ENABLED:"false",PROVIDER_EXECUTION_ENABLED:"false",QUICKTELLER_STAGING_WEBHOOK_SECRET:secret,
    DB:{prepare(sql){return {bind(...args){return {async run(){assert.match(sql,/INSERT INTO provider_webhook_inbox/);if(!rows.has(args[1]))rows.set(args[1],args);},async first(){assert.match(sql,/SELECT payload_sha256/);return rows.has(args[0])?{payload_sha256:rows.get(args[0])[3]}:null;}}}}}}};
  return {env,rows};
}
test("valid callback stores only evidence, returns empty 200 and retries are idempotent",async()=>{
  const {env,rows}=fixture(); const raw=JSON.stringify(data,null,2);
  const response=await handle(req(raw),env);assert.equal(response.status,200);assert.equal(await response.text(),"");
  assert.equal((await handle(req(raw),env)).status,200);assert.equal(rows.size,1);
  assert.doesNotMatch(JSON.stringify([...rows.values()]),/synthetic customer|fixture123|responseCode/);
});
test("unsigned, modified and malformed callbacks never write",async()=>{
  const {env,rows}=fixture();
  for(const request of [req(JSON.stringify(data),""),req(JSON.stringify(data)+" ",sign(JSON.stringify(data)))])assert.equal((await handle(request,env)).status,401);
  assert.equal((await handle(req("{"),env)).status,400);
  assert.equal((await handle(req(JSON.stringify({...data,event:"PAYOUT.COMPLETED"})),env)).status,400);
  assert.equal((await handle(req("x".repeat(65537)),env)).status,413);assert.equal(rows.size,0);
});
test("same reference across separate actions is distinct; conflicting bytes are rejected",async()=>{
  const {env,rows}=fixture();assert.equal((await handle(req(),env)).status,200);
  assert.equal((await handle(req(JSON.stringify({...data,event:"TRANSACTION.UPDATED"})),env)).status,200);
  assert.equal((await handle(req(JSON.stringify({...data,data:{responseCode:"99"}})),env)).status,409);assert.equal(rows.size,2);
});
test("disabled, production, missing credential and unavailable DB fail closed",async()=>{
  const {env,rows}=fixture();
  for (const patch of [{ENVIRONMENT:"production"},{QUICKTELLER_WEBHOOK_MONITORING_ENABLED:"false"},{PAYMENT_EXECUTION_ENABLED:"true"},{PROVIDER_EXECUTION_ENABLED:"true"}])assert.equal((await handle(req(),{...env,...patch})).status,404);
  assert.equal((await handle(req(),{...env,QUICKTELLER_STAGING_WEBHOOK_SECRET:undefined})).status,503);
  assert.equal((await handle(req(),{...env,DB:{prepare(){throw new Error("sensitive");}}})).status,503);
  assert.equal((await handle(req(undefined,undefined,"GET"),env)).status,405);assert.equal(rows.size,0);
});
