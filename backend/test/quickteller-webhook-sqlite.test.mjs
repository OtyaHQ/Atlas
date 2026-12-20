import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import staging from "../src/staging-entrypoint.mjs";

const secret = "synthetic-local-test-signing-key-only";
const payload = {event:"TRANSACTION.COMPLETED",uuid:"local-reference",timestamp:1700000000000,data:{responseCode:"00",merchantCustomerName:"Synthetic Name"}};
const request = (raw, signature=createHmac("sha512",secret).update(raw).digest("hex")) => new Request("https://stage.invalid/v1/webhooks/quickteller",{method:"POST",headers:{"content-type":"application/json","x-interswitch-signature":signature},body:raw});

test("private staging route verifies signed delivery and uses actual repository schema",async()=>{
  const sql = new DatabaseSync(":memory:");
  try {
    sql.exec("PRAGMA foreign_keys=ON");
    sql.exec(readFileSync(new URL("../schema/bootstrap.sql",import.meta.url),"utf8"));
    const DB = {prepare(query) { return {bind(...params) {const stmt=sql.prepare(query);
      // D1 numeric placeholders are named parameters in Node sqlite.
      const bound=Object.fromEntries(params.map((v,i)=>[String(i+1),v]));
      return {async run(){return stmt.run(bound);},async first(){return stmt.get(bound)??null;}};
    }};}};
    const env={ENVIRONMENT:"staging",PAYMENT_EXECUTION_ENABLED:"false",PROVIDER_EXECUTION_ENABLED:"false",AI_ENABLED:"false",PHONE_VERIFICATION_ENABLED:"false",ACCOUNT_EVENT_EMAIL_ENABLED:"false",OID_STAGING_ACCESS_TOKEN:"synthetic-identity-test-bridge-token-1234",OID:{async fetch(){throw new Error("identity must not be invoked");}},QUICKTELLER_WEBHOOK_MONITORING_ENABLED:"true",QUICKTELLER_STAGING_WEBHOOK_SECRET:secret,DB};
    const body=JSON.stringify(payload);
    assert.equal((await staging.fetch(request(body),{...env,QUICKTELLER_WEBHOOK_MONITORING_ENABLED:"false"})).status,404);
    assert.equal((await staging.fetch(request(body,"f".repeat(128)),env)).status,401);
    assert.equal((await staging.fetch(request(body),env)).status,200);
    assert.equal((await staging.fetch(request(body),env)).status,200);
    assert.equal((await staging.fetch(request(JSON.stringify({...payload,data:{responseCode:"99"}})),env)).status,409);
    const rows=sql.prepare("SELECT provider_code,event_type,payload_sha256,signature_valid,sanitized_payload_json,processing_status FROM provider_webhook_inbox").all();
    assert.equal(rows.length,1);assert.equal(rows[0].provider_code,"QUICKTELLER");assert.equal(rows[0].signature_valid,1);assert.equal(rows[0].processing_status,"RECEIVED");assert.equal(rows[0].sanitized_payload_json,null);
    assert.match(rows[0].payload_sha256,/^[a-f0-9]{64}$/);
    for(const table of ["payment_intents","payment_attempts","journal_entries","journal_lines","reconciliation_sessions"]){
      assert.equal(sql.prepare("SELECT count(*) AS n FROM "+table).get().n,0,table);
    }
    assert.equal(sql.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
    assert.equal(sql.prepare("PRAGMA foreign_key_check").all().length,0);
  } finally {sql.close();}
});
