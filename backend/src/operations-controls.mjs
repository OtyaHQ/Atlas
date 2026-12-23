import { readJsonObject } from "./http-input.mjs";

const financeRoles=new Set(["OWNER","ADMIN","ACCOUNTANT","AUDITOR"]);
const approvers=new Set(["OWNER","ADMIN"]);
const ID=/^[A-Za-z0-9._:-]{1,80}$/;
const KEY=/^[A-Za-z0-9._:-]{8,80}$/;
const MAX_UGX=1_000_000_000_000;
const safeId=v=>typeof v==="string"&&ID.test(v);
const text=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():"";
const validAmount=v=>Number.isSafeInteger(v)&&v>0&&v<=MAX_UGX;
const json=(body,status=200,requestId)=>Response.json({...body,requestId},{status,headers:{"cache-control":"private, no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer",...(requestId?{"x-request-id":requestId}:{})}});
const err=(error,status,id)=>json({error},status,id);
const keysOnly=(body,fields)=>Object.keys(body).every(k=>fields.includes(k));
async function hash(s){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(s)))),x=>x.toString(16).padStart(2,"0")).join("");}
async function replay(db,company,scope,key,fingerprint,requestId){
 const row=await db.prepare("SELECT request_fingerprint,response_status,response_body_json FROM idempotency_records WHERE company_id=?1 AND operation_scope=?2 AND idempotency_key=?3").bind(company,scope,key).first();
 if(!row)return null;
 if(row.request_fingerprint!==fingerprint)return err("idempotency_key_payload_conflict",409,requestId);
 try{return json({...JSON.parse(row.response_body_json),idempotentReplay:true},Number(row.response_status),requestId)}catch{return err("operation_result_unavailable",503,requestId)}
}
function resultStatement(db,company,scope,key,fp,status,body,kind,id){
 return db.prepare("INSERT INTO idempotency_records(id,company_id,operation_scope,idempotency_key,request_fingerprint,response_status,response_body_json,resource_type,resource_id) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)")
 .bind(crypto.randomUUID(),company,scope,key,fp,status,JSON.stringify(body),kind,id);
}
function audit(db,company,actor,action,kind,id,reason,requestId,after){
 return db.prepare("INSERT INTO audit_events(id,company_id,actor_id,action,entity_type,entity_id,reason,request_id,after_state_json) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)")
 .bind(crypto.randomUUID(),company,actor,action,kind,id,reason,requestId,JSON.stringify(after));
}
const branchLookup=(db,company,branch)=>db.prepare("SELECT id FROM branches WHERE company_id=?1 AND id=?2 AND status='ACTIVE'").bind(company,branch).first();

// All metrics use existing business records. These are review signals, not allegations.
// Amounts across categories can overlap and must never be added together.
const riskQueries=[
 ["cash_review","Cash sessions awaiting review", "MEDIUM", "cash_sessions", "status='SUBMITTED'", "ABS(COALESCE(difference_amount,0))"],
 ["cash_disputes","Disputed cash sessions","HIGH","cash_sessions","status='DISPUTED'","ABS(COALESCE(difference_amount,0))"],
 ["unresolved_reconciliations","Unresolved reconciliation differences","HIGH","reconciliation_sessions","status IN ('OPEN','SUBMITTED','REJECTED') AND difference_amount<>0","ABS(difference_amount)"],
 ["unknown_payments","Unknown or stale pending payments","HIGH","payment_intents","status='UNKNOWN' OR (status='PENDING' AND datetime(updated_at)<datetime('now','-30 minutes'))","amount"],
 ["provider_evidence","Agency transactions lacking final provider evidence","HIGH","provider_transaction_records","provider_status IN ('NOT_CHECKED','PENDING','UNKNOWN') OR (provider_status='SUCCEEDED' AND evidence_level NOT IN ('STATEMENT_MATCHED','PROVIDER_FEED'))","amount"],
 ["expense_review","Expenses awaiting independent approval","MEDIUM","business_expenses","status='RECORDED'","amount"],
 ["purchase_review","Purchase orders awaiting approval","MEDIUM","purchase_orders","status='DRAFT'","total_amount"],
 ["self_approved_expenses","Historical expense self-approvals","HIGH","business_expenses","status='APPROVED' AND approved_by=recorded_by","amount"],
];
async function risk(db,company,branch,requestId){
 // A single D1 batch gives one coherent read snapshot for the entire dashboard.
 const specs=riskQueries.map(([code,label,severity,table,predicate,amount])=>({code,label,severity,statement:db.prepare(
  "SELECT COUNT(*) AS count,COALESCE(SUM("+amount+"),0) AS amountUGX FROM "+table+" WHERE company_id=?1 AND (?2 IS NULL OR branch_id=?2) AND ("+predicate+")").bind(company,branch)}));
 specs.push({code:"journal_integrity",label:"Posted journals out of balance",severity:"HIGH",statement:db.prepare(
  "SELECT COUNT(*) AS count,COALESCE(SUM(ABS(b.difference)),0) AS amountUGX FROM journal_entry_balances b JOIN journal_entries j ON j.company_id=b.company_id AND j.id=b.journal_entry_id WHERE j.company_id=?1 AND (?2 IS NULL OR j.branch_id=?2) AND j.status='POSTED' AND b.difference<>0").bind(company,branch)});
 specs.push({code:"low_stock",label:"Product/location pairs below reorder level",severity:"MEDIUM",statement:db.prepare(
  "SELECT COUNT(*) AS count FROM (SELECT p.id,l.id FROM products p JOIN inventory_locations l ON l.company_id=p.company_id AND l.status='ACTIVE' JOIN branches b ON b.company_id=l.company_id AND b.id=l.branch_id AND b.status='ACTIVE' LEFT JOIN stock_movements s ON s.company_id=p.company_id AND s.product_id=p.id AND s.location_id=l.id WHERE p.company_id=?1 AND (?2 IS NULL OR l.branch_id=?2) AND p.status='ACTIVE' AND p.track_stock=1 AND p.reorder_level>0 GROUP BY p.id,l.id HAVING COALESCE(SUM(s.quantity_delta),0)<p.reorder_level)").bind(company,branch)});
 const rows=await db.batch(specs.map(s=>s.statement));
 if(!Array.isArray(rows)||rows.length!==specs.length)throw Error("risk_snapshot_unavailable");
 const signals=specs.map(({code,label,severity},i)=>{
  const row=rows[i].results?.[0];
  if(!row||!Number.isSafeInteger(row.count)||row.count<0||
      (row.amountUGX!==undefined&&(!Number.isSafeInteger(row.amountUGX)||row.amountUGX<0)))throw Error("risk_snapshot_invalid");
  return {code,label,severity,count:row.count,...(row.amountUGX===undefined?{}:{amountUGX:row.amountUGX})};
 });
 return json({data:{scope:{branchId:branch,level:branch?"BRANCH":"COMPANY"},asOf:new Date().toISOString(),signals,pendingAgeMinutes:30,amountsMayOverlap:true}},200,requestId);
}

export async function handleOperationalRoutes(request,env,identity,membership,url,requestId){
 if(!url.pathname.startsWith("/v1/operations/"))return null;
 if(!membership||membership.status!=="ACTIVE"||!financeRoles.has(membership.role_key)||identity?.emailVerified!==true||!safeId(identity.userId))return err("operations_access_denied",403,requestId);
 if(!env.DB?.prepare||!env.DB?.batch)return err("operations_unavailable",503,requestId);
 const company=membership.company_id,actor=identity.userId,role=membership.role_key,db=env.DB;
 if(!safeId(company))return err("operations_access_denied",403,requestId);
 const q=url.searchParams.get("branchId"),h=request.headers.get("x-branch-id");
 if((q!==null&&!safeId(q))||(h!==null&&!safeId(h))||(q&&h&&q!==h))return err("invalid_branch_scope",400,requestId);
 const assigned=approvers.has(role)?null:membership.branch_id||null;
 if(assigned&&(q||h)&&assigned!==(q||h))return err("branch_access_denied",403,requestId);
 const branch=assigned||q||h||null;
 try{
  if(branch&&!await branchLookup(db,company,branch))return err("active_company_branch_required",404,requestId);
  const path=url.pathname;
  if(request.method==="GET"&&path==="/v1/operations/risk")return await risk(db,company,branch,requestId);
  if(request.method==="GET"&&path==="/v1/operations/expenses"){
   const rows=(await db.prepare("SELECT id,branch_id,expense_reference,category_code,description,amount,status,created_at,CASE WHEN recorded_by<>?3 AND status='RECORDED' AND payment_intent_id IS NULL THEN 1 ELSE 0 END AS independent_review_possible FROM business_expenses WHERE company_id=?1 AND (?2 IS NULL OR branch_id=?2) ORDER BY CASE status WHEN 'RECORDED' THEN 0 ELSE 1 END,created_at DESC LIMIT 100").bind(company,branch,actor).all()).results??[];
   return json({data:rows.map(({independent_review_possible,...r})=>({...r,mayReview:approvers.has(role)&&membership.company_status==="ACTIVE"&&independent_review_possible===1})),limit:100},200,requestId);
  }
  if(request.method==="GET"&&path==="/v1/operations/inventory/reference"){
   if(!approvers.has(role)||branch)return err("company_inventory_access_required",403,requestId);
   const [locations,products]=await Promise.all([
     db.prepare("SELECT l.id,l.branch_id,l.name,b.name AS branch_name FROM inventory_locations l JOIN branches b ON l.company_id=b.company_id AND l.branch_id=b.id WHERE l.company_id=?1 AND l.status='ACTIVE' AND b.status='ACTIVE' ORDER BY b.name,l.name LIMIT 100").bind(company).all(),
     db.prepare("SELECT id,sku,name FROM products WHERE company_id=?1 AND status='ACTIVE' AND track_stock=1 ORDER BY name LIMIT 200").bind(company).all(),
   ]);
   return json({data:{locations:locations.results??[],products:products.results??[]},limits:{locations:100,products:200}},200,requestId);
  }
  if(request.method!=="POST")return err("operations_route_not_found",404,requestId);
  if(membership.company_status!=="ACTIVE")return err("company_setup_incomplete",423,requestId);
  const review=path.match(/^\/v1\/operations\/expenses\/([A-Za-z0-9._:-]{1,80})\/review$/);
  if(!["/v1/operations/expenses","/v1/operations/stock-transfer"].includes(path)&&!review)return err("operations_route_not_found",404,requestId);
  if(role==="AUDITOR"||((review||path.endsWith("stock-transfer"))&&!approvers.has(role)))return err("operations_write_access_denied",403,requestId);
  const key=request.headers.get("idempotency-key")||"";
  if(!KEY.test(key))return err("idempotency_key_required",400,requestId);
  const parsed=await readJsonObject(request,4096);
  if(parsed.error)return err(parsed.error,parsed.status,requestId);
  const b=parsed.value;
  if(path==="/v1/operations/expenses"){
   if(!branch)return err("branch_selection_required",400,requestId);
   const category=text(b.categoryCode,32).toUpperCase(),description=text(b.description,240),amount=b.amountUGX;
   if(!keysOnly(b,["categoryCode","description","amountUGX"])||!/^[A-Z0-9_]{2,32}$/.test(category)||description.length<4||!validAmount(amount))return err("invalid_expense",400,requestId);
   const scope="OP_EXPENSE_RECORD",fp=await hash([actor,branch,category,description,amount]);
   const prior=await replay(db,company,scope,key,fp,requestId);if(prior)return prior;
   const id=crypto.randomUUID(),reference="EXP-"+id.slice(0,18).toUpperCase();
   const body={data:{id,expenseReference:reference,branchId:branch,amountUGX:amount,status:"RECORDED",paymentExecuted:false,journalPosted:false}};
   try{
    await db.batch([db.prepare("INSERT INTO business_expenses(id,company_id,branch_id,expense_reference,category_code,description,amount,status,idempotency_key,recorded_by) VALUES (?1,?2,?3,?4,?5,?6,?7,'RECORDED',?8,?9)").bind(id,company,branch,reference,category,description,amount,"EXPENSE:"+key,actor),
     audit(db,company,actor,"EXPENSE_RECORDED","BUSINESS_EXPENSE",id,null,requestId,{branchId:branch,categoryCode:category,amountUGX:amount,status:"RECORDED"}),
     resultStatement(db,company,scope,key,fp,201,body,"BUSINESS_EXPENSE",id)]);
    return json(body,201,requestId);
   }catch{return await replay(db,company,scope,key,fp,requestId)||err("expense_record_conflict",409,requestId);}
  }
  if(review){
   if(!branch)return err("branch_selection_required",400,requestId);
   const id=review[1],decision=b.decision,reason=text(b.reason,240);
   if(!keysOnly(b,["decision","reason"])||!["APPROVED","VOIDED"].includes(decision)||reason.length<4)return err("invalid_expense_review",400,requestId);
   const scope="OP_EXPENSE_REVIEW:"+id,fp=await hash([actor,branch,id,decision,reason]);
   const expense=await db.prepare("SELECT id,status,recorded_by,payment_intent_id,amount FROM business_expenses WHERE company_id=?1 AND branch_id=?2 AND id=?3").bind(company,branch,id).first();
   if(!expense)return err("expense_not_found",404,requestId);
   if(expense.recorded_by===actor)return err("independent_expense_reviewer_required",403,requestId);
   const prior=await replay(db,company,scope,key,fp,requestId);if(prior)return prior;
   if(expense.status!=="RECORDED"||expense.payment_intent_id!==null)return err("expense_not_reviewable",409,requestId);
   const body={data:{id,branchId:branch,status:decision,amountUGX:expense.amount,paymentExecuted:false,journalPosted:false}};
   try{
    await db.batch([db.prepare("INSERT INTO expense_review_events(id,company_id,expense_id,branch_id,decision,reviewed_by,reason,request_id) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)").bind(crypto.randomUUID(),company,id,branch,decision,actor,reason,requestId),
     resultStatement(db,company,scope,key,fp,200,body,"BUSINESS_EXPENSE",id)]);
    return json(body,200,requestId);
   }catch{return await replay(db,company,scope,key,fp,requestId)||err("expense_review_conflict",409,requestId);}
  }
  // Instant, physically completed, internal stock handoff only (not dispatch/in-transit).
  if(branch)return err("company_inventory_access_required",403,requestId);
  const {sourceLocationId:source,destinationLocationId:destination,productId:product,quantity,confirmed}=b,reason=text(b.reason,240);
  if(!keysOnly(b,["sourceLocationId","destinationLocationId","productId","quantity","confirmed","reason"])||
    ![source,destination,product].every(safeId)||source===destination||
    !Number.isSafeInteger(quantity)||quantity<1||quantity>10000||confirmed!==true||reason.length<4)return err("invalid_stock_transfer",400,requestId);
  const scope="OP_STOCK_TRANSFER",fp=await hash([actor,source,destination,product,quantity,reason]);
  const prior=await replay(db,company,scope,key,fp,requestId);if(prior)return prior;
  const p=await db.prepare("SELECT id,cost_amount FROM products WHERE company_id=?1 AND id=?2 AND status='ACTIVE' AND track_stock=1").bind(company,product).first();
  const locations=(await db.prepare("SELECT l.id,l.branch_id FROM inventory_locations l JOIN branches b ON b.company_id=l.company_id AND b.id=l.branch_id WHERE l.company_id=?1 AND l.id IN (?2,?3) AND l.status='ACTIVE' AND b.status='ACTIVE'").bind(company,source,destination).all()).results??[];
  if(!p||locations.length!==2)return err("active_product_and_locations_required",404,requestId);
  const balance=async l=>Number((await db.prepare("SELECT COALESCE(SUM(quantity_delta),0) AS quantity FROM stock_movements WHERE company_id=?1 AND product_id=?2 AND location_id=?3").bind(company,product,l).first())?.quantity);
  const [from,onHand]=await Promise.all([balance(source),balance(destination)]);
  if(!Number.isSafeInteger(from)||!Number.isSafeInteger(onHand)||from<quantity||onHand<0||!Number.isSafeInteger(onHand+quantity))return err("insufficient_or_invalid_stock",409,requestId);
  const id=crypto.randomUUID(),body={data:{id,productId:product,sourceLocationId:source,destinationLocationId:destination,quantity,sourceRemaining:from-quantity,destinationOnHand:onHand+quantity,status:"COMPLETED"}};
  const move=(location,type,delta,after,suffix)=>db.prepare("INSERT INTO stock_movements(id,company_id,product_id,location_id,movement_type,quantity_delta,quantity_after,unit_cost_amount,reference_type,reference_id,idempotency_key,actor_id,reason) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,'STOCK_TRANSFER',?9,?10,?11,?12)").bind(crypto.randomUUID(),company,product,location,type,delta,after,p.cost_amount,id,"TRANSFER:"+key+suffix,actor,reason);
  try{
   // The pre-existing stock balance trigger checks current balances at insert;
   // a racing sale or transfer aborts both sides and the audit/idempotency record.
   await db.batch([move(source,"TRANSFER_OUT",-quantity,from-quantity,":OUT"),move(destination,"TRANSFER_IN",quantity,onHand+quantity,":IN"),
    audit(db,company,actor,"STOCK_TRANSFER_COMPLETED","STOCK_TRANSFER",id,reason,requestId,body.data),
    resultStatement(db,company,scope,key,fp,201,body,"STOCK_TRANSFER",id)]);
   return json(body,201,requestId);
  }catch{return await replay(db,company,scope,key,fp,requestId)||err("stock_transfer_conflict",409,requestId);}
 }catch{return err("operations_unavailable",503,requestId)}
}
