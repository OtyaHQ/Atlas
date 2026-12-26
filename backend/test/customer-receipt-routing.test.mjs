import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeReceiptPhone, prepareReceiptRouting, resolveReceiptRecipient } from '../src/customer-receipt-automatic.mjs';
import { handleCustomerReceiptHistory } from '../src/customer-receipt-history.mjs';

const phone = '+256700000000';
const fixtureToken = 'synthetic-only-service-token-not-a-real-credential';
const request = new Request('https://atlas.invalid/v1/sales',{headers:{authorization:'Bearer synthetic-staff'}});
const verified = {userId:'synthetic-staff',emailVerified:true};
const context = {scopedBranchId:'branch-one'};

test('checkout normalizes equivalent numbers and rejects invalid input',async()=>{
  assert.equal(normalizeReceiptPhone('0700 000 000'),phone);
  assert.equal(normalizeReceiptPhone('256700000000'),phone);
  assert.equal(normalizeReceiptPhone('+1 202 555 0100'),null);
  assert.equal(normalizeReceiptPhone('0700e12345'),null);
  const env = {CLIENT_RECEIPT_SERVICE_TOKEN:{async get(){return fixtureToken;}}};
  const a = await prepareReceiptRouting(env,phone);
  assert.match(a.fingerprint,/^[0-9a-f]{64}$/);
  assert.equal(a.fingerprint,(await prepareReceiptRouting(env,normalizeReceiptPhone('0700 000 000'))).fingerprint);
  assert.notEqual(a.fingerprint,(await prepareReceiptRouting(env,'+256700000001')).fingerprint);
  assert.equal((await prepareReceiptRouting({},phone)).token,'');
  assert.equal((await prepareReceiptRouting(env,null)).fingerprint,null);
});

test('disabled, unverified, missing setup, oversized, unmatched and unavailable lookup fail to guest without leaking identity',async()=>{
  const routing = await prepareReceiptRouting({CLIENT_RECEIPT_SERVICE_TOKEN:fixtureToken},phone);
  let calls=0;
  const db={prepare(){return {async first(){return {n:4};}};}};
  const env={CLIENT_AUTOMATIC_RECEIPTS_ENABLED:'true',DB:db,OID:{async fetch(){calls++;return Response.json({ok:true,recipient_subject:null});}}};
  assert.equal(await resolveReceiptRecipient(request,{...env,CLIENT_AUTOMATIC_RECEIPTS_ENABLED:'false'},verified,context,phone,routing),null);
  assert.equal(await resolveReceiptRecipient(request,env,{...verified,emailVerified:false},context,phone,routing),null);
  assert.equal(await resolveReceiptRecipient(request,env,verified,context,phone,{token:''}),null);
  assert.equal(await resolveReceiptRecipient(request,{...env,DB:{prepare(){return{async first(){return{n:3};}};}}},verified,context,phone,routing),null);
  assert.equal(calls,0);
  assert.equal(await resolveReceiptRecipient(request,env,verified,context,phone,routing),null);
  assert.equal(calls,1);
  for(const response of [()=>new Response(null,{status:503}),()=>Response.json({ok:true,recipient_subject:'bad subject'}),()=>Response.json({ok:true,recipient_subject:'x'.repeat(5000)}),()=>new Response('{broken',{headers:{'content-type':'application/json'}})]) {
    const unavailable={...env,OID:{async fetch(){return response();}}};
    assert.equal(await resolveReceiptRecipient(request,unavailable,verified,context,phone,routing),null);
  }
  assert.equal(await resolveReceiptRecipient(request,{...env,OID:{async fetch(){throw new Error('synthetic outage');}}},verified,context,phone,routing),null);
});

test('customer history rejects a mismatched or oversized identity proof before any database read', async()=>{
  const req=new Request('https://atlas.invalid/v1/client/receipts',{headers:{authorization:'Bearer synthetic-customer'}});
  const identity={userId:'synthetic-customer',emailVerified:true};
  const env={CLIENT_RECEIPT_HISTORY_ENABLED:'true',DB:{prepare(){assert.fail('DB must not be accessed');}},OID:{async fetch(){return Response.json({ok:true,user_id:'different-user',ready:true,email_verified:true,phone_verified:true});}}};
  assert.equal((await handleCustomerReceiptHistory(req,env,identity)).status,403);
  env.OID={async fetch(){return Response.json({padding:'x'.repeat(5000),ok:true,user_id:identity.userId,ready:true,email_verified:true,phone_verified:true});}};
  assert.equal((await handleCustomerReceiptHistory(req,env,identity)).status,503);
  assert.equal((await handleCustomerReceiptHistory(req,{...env,CLIENT_RECEIPT_HISTORY_ENABLED:'false'},identity)).status,503);
});
