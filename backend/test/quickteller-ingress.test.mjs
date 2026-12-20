import test from "node:test";
import assert from "node:assert/strict";
import ingress from "../src/quickteller-ingress.mjs";
const url="https://sandbox.example/v1/webhooks/quickteller";
const signature="a".repeat(128);
const raw=' { "data": {}, "event": "TRANSACTION.CREATED" } ';
const make=(overrides={})=>new Request(url,{method:"POST",headers:{"content-type":"application/json","x-interswitch-signature":signature,"authorization":"must-not-forward","cf-connecting-ip":"192.0.2.10"},body:raw,...overrides});
const env={ENVIRONMENT:"staging",QUICKTELLER_INGRESS_ENABLED:"true",QUICKTELLER_ALLOWED_SOURCE_IPS:"192.0.2.10",OPOINT_STAGING:{fetch:async()=>{throw Error("unexpected forwarding")}}};
test("closed by default and outside staging",async()=>{
  assert.equal((await ingress.fetch(make(),{...env,QUICKTELLER_INGRESS_ENABLED:"false"})).status,404);
  assert.equal((await ingress.fetch(make(),{...env,ENVIRONMENT:"production"})).status,404);
});
test("only accepts exact POST with signature and JSON",async()=>{
  assert.equal((await ingress.fetch(new Request(url+"?q=x"),env)).status,404);
  assert.equal((await ingress.fetch(new Request("https://sandbox.example/health"),env)).status,404);
  assert.equal((await ingress.fetch(new Request(url),env)).status,405);
  assert.equal((await ingress.fetch(make({headers:{"content-type":"application/json","cf-connecting-ip":"192.0.2.10"}}),env)).status,401);
  assert.equal((await ingress.fetch(make({headers:{"content-type":"text/plain","x-interswitch-signature":signature,"cf-connecting-ip":"192.0.2.10"}}),env)).status,415);
  assert.equal((await ingress.fetch(make({body:"x".repeat(65537)}),env)).status,413);
});
test("forwards exact raw bytes and only required headers; strips upstream body",async()=>{
  const response=await ingress.fetch(make(),{...env,OPOINT_STAGING:{fetch:async r=>{
    assert.equal(await r.text(),raw);
    assert.equal(r.headers.get("x-interswitch-signature"),signature);
    assert.equal(r.headers.get("authorization"),null);
    assert.equal(new URL(r.url).pathname,"/v1/webhooks/quickteller");
    return new Response("private body",{status:200});
  }}});
  assert.equal(response.status,200);assert.equal(await response.text(),"");
});
test("propagates expected errors and fails closed on unexpected upstream errors",async()=>{
  for(const status of [401,409,503,500]){const response=await ingress.fetch(make(),{...env,OPOINT_STAGING:{fetch:async()=>new Response(null,{status})}});assert.equal(response.status,status===500?503:status)}
  assert.equal((await ingress.fetch(make(),env)).status,503);
});

test("source IP gate denies unconfigured, missing, and untrusted origins before forwarding",async()=>{
  assert.equal((await ingress.fetch(make(),{...env,QUICKTELLER_ALLOWED_SOURCE_IPS:""})).status,403);
  assert.equal((await ingress.fetch(make({headers:{"content-type":"application/json","x-interswitch-signature":signature,"x-forwarded-for":"192.0.2.10"}}),env)).status,403);
  assert.equal((await ingress.fetch(make({headers:{"content-type":"application/json","x-interswitch-signature":signature,"cf-connecting-ip":"192.0.2.11"}}),env)).status,403);
});
