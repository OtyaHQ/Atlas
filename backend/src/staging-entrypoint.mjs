import worker from "./index.mjs";
import { handleQuicktellerStagingWebhook } from "./quickteller-webhook.mjs";

const validFixtureSubject=/^oid-fixture-[a-z0-9-]{1,48}$/;
const validFixtureEmail=/^[a-z0-9._-]{1,64}@example\.test$/;
const syntheticCompany=/^staging-fixture-[a-z0-9-]{1,48}$/;
const safeId=/^[A-Za-z0-9._:-]{1,80}$/;
const reject=(error,status)=>Response.json({error},{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff"}});
function rehearsalRoute(method,path){
 if(method==="GET")return ["/v1/products","/v1/stock","/v1/cash/accounts","/v1/cash/sessions","/v1/operations/risk","/v1/operations/expenses","/v1/operations/inventory/reference"].includes(path);
 if(method!=="POST")return false;
 return ["/v1/cash/sessions","/v1/sales","/v1/operations/expenses","/v1/operations/stock-transfer"].includes(path)||
 /^\/v1\/cash\/sessions\/[A-Za-z0-9._:-]{1,80}\/(submit|review)$/.test(path)||
 /^\/v1\/operations\/expenses\/[A-Za-z0-9._:-]{1,80}\/review$/.test(path);
}
async function fixtureGate(request,env,oid){
 const configured=env.STAGING_REHEARSAL_COMPANY_ID;
 const url=new URL(request.url);
 if(typeof configured!=="string"||!safeId.test(configured)||
   url.searchParams.getAll("companyId").length!==1||url.searchParams.get("companyId")!==configured||
   (request.headers.get("x-company-id")&&request.headers.get("x-company-id")!==configured))return reject("synthetic_company_scope_required",403);
 const bearer=request.headers.get("authorization");
 if(!bearer?.startsWith("Bearer ")||bearer.length>8192)return reject("unauthorized",401);
 try{
   const proof=await oid.fetch(new Request("https://oid/auth/verify",{headers:{authorization:bearer,accept:"application/json"},signal:AbortSignal.timeout(8000)}));
   if(!proof.ok)return reject("staging_identity_unavailable",proof.status===401||proof.status===403?401:503);
   const data=await proof.json();
   if(data?.ok!==true||!validFixtureSubject.test(data.user_id??"")||!validFixtureEmail.test(data.email??"")||
     ![true,1,"true"].includes(data.email_verified))return reject("synthetic_verified_identity_required",403);
   const companies=(await env.DB.prepare("SELECT id,slug FROM companies LIMIT 2").all()).results??[];
   if(companies.length!==1||companies[0].id!==configured||!syntheticCompany.test(companies[0].slug??""))return reject("isolated_fixture_company_required",403);
   // An accidentally mixed staff directory must never be used in this rehearsal.
   const invalid=await env.DB.prepare("SELECT COUNT(*) AS total FROM staff_memberships WHERE company_id=?1 AND (identity_subject NOT LIKE 'oid-fixture-%' OR email IS NULL OR email NOT LIKE '%@example.test')").bind(configured).first();
   if(!invalid||Number(invalid.total)!==0)return reject("synthetic_staff_directory_required",403);
   return null;
 }catch{return reject("staging_fixture_verification_unavailable",503)}
}
// Private acceptance surface: identity reads, opt-in synthetic operational
// rehearsal, and separately gated synthetic webhook evidence only.
export default {
 async fetch(request,env){
  if(env.ENVIRONMENT!=="staging"||
   ["PAYMENT_EXECUTION_ENABLED","PROVIDER_EXECUTION_ENABLED","AI_ENABLED","PHONE_VERIFICATION_ENABLED","ACCOUNT_EVENT_EMAIL_ENABLED"]
    .some(name=>env[name]!=="false")||
   typeof env.OID_STAGING_ACCESS_TOKEN!=="string"||env.OID_STAGING_ACCESS_TOKEN.length<32||!env.OID?.fetch
   ||env.CLIENT_AUTOMATIC_RECEIPTS_ENABLED==="true"||env.CLIENT_RECEIPT_HISTORY_ENABLED==="true"){
   return reject("staging_configuration_invalid",503);
  }
  const path=new URL(request.url).pathname;
  if(path==="/v1/webhooks/quickteller")return handleQuicktellerStagingWebhook(request,env);
  const origin=env.OID;
  const oid={async fetch(upstream){
   if(upstream.method!=="GET"||new URL(upstream.url).pathname!=="/auth/verify")return reject("staging_identity_route_not_enabled",403);
   const headers=new Headers(upstream.headers);headers.set("x-oid-staging-token",env.OID_STAGING_ACCESS_TOKEN);
   return origin.fetch(new Request(upstream,{headers}));
  }};
  if(!(request.method==="GET"&&["/health","/v1/me"].includes(path))){
   if(env.STAGING_OPERATIONS_REHEARSAL_ENABLED!=="true"||!rehearsalRoute(request.method,path))
     return reject(request.method!=="GET"?"method_not_allowed":"staging_route_not_enabled",request.method!=="GET"?405:404);
   const failure=await fixtureGate(request,env,oid);
   if(failure)return failure;
  }
  return worker.fetch(request,{...env,OID:oid});
 }
};
