import test from "node:test";
import assert from "node:assert/strict";
import { projectPurchaseLookup, normalizePurchaseReference } from "../src/purchase-lookup.mjs";

const base = {receipt_number:"OTY-123",status:"COMPLETED",currency:"UGX",total_amount:3000,
  completed_at:"2026-12-24",branch_name:"Main",customer_linked:0,receipt_status:null,journal_posted:1,
  lines:JSON.stringify([{sku:"CABLE",name:"Cable",quantity:2,unitPrice:1500,total:3000,unit_cost_amount:1000}])};
const payment={provider:"CASH",status:"SUCCEEDED",amount:3000,allocated:3000,matches:1,reversal:0};
const record=(p=payment,overrides={})=>projectPurchaseLookup({...base,payments:JSON.stringify(p?[p]:[]),...overrides});

test("cash posting and historical non-serialized product quantities without private cost",()=>{
 const result=record();
 assert.equal(result.paymentState,"CASH_RECORDED"); assert.equal(result.customerLinked,false);
 assert.deepEqual(result.items,[{sku:"CABLE",name:"Cable",quantity:2,unitPrice:1500,total:3000}]);
 assert.equal(result.receiptStatus,"NOT_ISSUED");
});
test("electronic provider status is not proof of independently verified receipt",()=>{
 assert.equal(record({...payment,provider:"QUICKTELLER"}).paymentState,"ELECTRONIC_REVIEW");
 assert.equal(record({...payment,provider:"MTN_MOMO"}).paymentState,"ELECTRONIC_REVIEW");
});
test("mismatched allocations, missing journal and incomplete records are held for review",()=>{
 for(const p of [null,{...payment,allocated:2999},{...payment,matches:0},{...payment,status:"UNKNOWN"}]) assert.equal(record(p).paymentState,"RECORD_REVIEW");
 assert.equal(record(payment,{journal_posted:0}).paymentState,"RECORD_REVIEW");
 assert.equal(record(payment,{lines:"[]"}).paymentState,"RECORD_REVIEW");
 assert.equal(record(payment,{status:"PENDING"}).paymentState,"NOT_CONFIRMED");
});
test("voids, refunds, reversals and pending reversal override success",()=>{
 for(const status of ["REFUNDED","PARTIALLY_REFUNDED","VOIDED"]) assert.equal(record(payment,{status}).paymentState,"REVERSAL_REVIEW");
 assert.equal(record({...payment,reversal:1}).paymentState,"REVERSAL_REVIEW");
 assert.equal(record(payment,{receipt_status:"VOIDED"}).paymentState,"REVERSAL_REVIEW");
});
test("exact bounded references without special query syntax",()=>{
 assert.equal(normalizePurchaseReference(" OTY-123 "), "OTY-123");
 for(const value of ["","A B","%","' OR 1=1","a".repeat(81),null]) assert.equal(normalizePurchaseReference(value),null);
});
