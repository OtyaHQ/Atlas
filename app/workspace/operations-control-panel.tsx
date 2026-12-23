"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";

type Branch={id:string;name:string};
type Signal={code:string;label:string;severity:"HIGH"|"MEDIUM";count:number;amountUGX?:number};
type Risk={asOf:string;signals:Signal[];scope:{branchId:string|null;level:string}};
type Expense={id:string;branch_id:string;expense_reference:string;description:string;category_code:string;amount:number;status:string;mayReview:boolean};
type Location={id:string;name:string;branch_name:string};
type Product={id:string;name:string;sku:string};
type Drawer={id:string;status:string;account_type:string;display_name:string};
type CashSession={id:string;cash_account_id:string;cash_account_name:string;status:string;opening_amount:number;expected_closing_amount:number;counted_closing_amount:number|null;difference_amount:number|null};
type Attempt={url:string;body:string;key:string};
const fmt=(v:number)=>"UGX "+v.toLocaleString("en-UG");
const box={border:"1px solid var(--workspace-border)",borderRadius:16,padding:20,marginBottom:16};
const fields={display:"grid",gap:12,maxWidth:640};
const field={display:"block",width:"100%",padding:9,border:"1px solid var(--workspace-border)",borderRadius:8};
function endpoint(path:string,company:string,branch="",area=""){
 const q=new URLSearchParams({companyId:company});if(branch)q.set("branchId",branch);if(area)q.set("workArea",area);
 return "/api/otyapoint/operations/"+path+"?"+q;
}
async function get<T>(url:string,signal:AbortSignal):Promise<T>{
 const response=await fetch(url,{cache:"no-store",credentials:"same-origin",signal});
 if(!response.ok)throw Error("Unavailable");
 const b=await response.json();if(!b||!("data" in b))throw Error("Invalid response");
 return b.data;
}
const messages:Record<string,string>={
 independent_expense_reviewer_required:"The person who recorded this expense cannot review it.",
 independent_cash_reviewer_required:"The person who opened or counted this drawer cannot review it.",
 cash_difference_requires_dispute:"A difference must be explicitly disputed and reviewed; it cannot be approved as matched.",
 insufficient_or_invalid_stock:"There is not enough stock in the source location.",
 cash_drawer_has_unresolved_session:"This drawer already has an unresolved session.",
 idempotency_key_payload_conflict:"This attempt conflicts with an earlier operation. Reconcile before retrying.",
};
function useOperation(done:()=>void){
 const [busy,setBusy]=useState(false),[pending,setPending]=useState<Attempt|null>(null),[message,setMessage]=useState("");
 const running=useRef(false);
 useEffect(()=>{if(!pending)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[pending]);
 async function send(url?:string,body?:object){
  if(running.current||(!pending&&(!url||!body)))return;
  const attempt=pending??{url:url!,body:JSON.stringify(body),key:crypto.randomUUID()};
  running.current=true;setBusy(true);setPending(attempt);setMessage("");
  try{
   const response=await fetch(attempt.url,{method:"POST",headers:{"content-type":"application/json","idempotency-key":attempt.key},body:attempt.body,credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(20000)});
   const data=await response.json().catch(()=>null);
   if(response.ok&&data?.data){setPending(null);setMessage("Operation recorded successfully.");done();}
   else if(!pending&&response.status>=400&&response.status<500&&data?.error){setPending(null);setMessage(messages[data.error]??"Operation not accepted. Check the current record and your permissions.");}
   else{setMessage("Result not confirmed. Retry exactly this attempt. Do not submit another operation.");}
  }catch{setMessage("Connection interrupted. Retry this exact operation before continuing.");}
  finally{running.current=false;setBusy(false);}
 }
 return {busy,pending,message,locked:busy||pending!==null,send};
}
function Feedback({op}:{op:ReturnType<typeof useOperation>}){
 return <div role="status" style={{marginTop:12}}>{op.message&&<p>{op.message}</p>}{op.pending&&<><p>Pending reference: <code>{op.pending.key}</code>. Keep this screen open until the result is confirmed.</p><button type="button" disabled={op.busy} onClick={()=>void op.send()}>Retry exact operation</button></>}</div>;
}
function BranchPicker({branches,branch,setBranch,all=false}:{branches:Branch[];branch:string;setBranch:(value:string)=>void;all?:boolean}){
 return <label>Branch<select value={branch} onChange={e=>setBranch(e.target.value)} style={field}><option value="">{all?"All permitted branches":"Select a branch"}</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>;
}

export function OperationsControlPanel({companyId,branches,role,active}:{companyId:string;branches:Branch[];role:string;active:boolean}){
 const [branch,setBranch]=useState(""),[risk,setRisk]=useState<Risk|null>(null),[expenses,setExpenses]=useState<Expense[]>([]),[reference,setReference]=useState<{locations:Location[];products:Product[]}|null>(null);
 const [error,setError]=useState(""),[generation,refresh]=useState(0),[loading,setLoading]=useState(false);
 const [category,setCategory]=useState(""),[description,setDescription]=useState(""),[amount,setAmount]=useState("");
 const [reviewId,setReviewId]=useState(""),[decision,setDecision]=useState("APPROVED"),[reviewReason,setReviewReason]=useState("");
 const [source,setSource]=useState(""),[destination,setDestination]=useState(""),[product,setProduct]=useState(""),[quantity,setQuantity]=useState(""),[reason,setReason]=useState(""),[confirmed,setConfirmed]=useState(false);
 const approver=["OWNER","ADMIN"].includes(role),writer=active&&role!=="AUDITOR";
 const op=useOperation(()=>{refresh(x=>x+1);setCategory("");setDescription("");setAmount("");setReviewId("");setReviewReason("");setQuantity("");setReason("");setConfirmed(false);});
 useEffect(()=>{
  const c=new AbortController();setLoading(true);setError("");setRisk(null);setExpenses([]);
  Promise.all([get<Risk>(endpoint("risk",companyId,branch),c.signal),get<Expense[]>(endpoint("expenses",companyId,branch),c.signal),
    approver?get<{locations:Location[];products:Product[]}>(endpoint("inventory/reference",companyId),c.signal):Promise.resolve(null)])
    .then(([r,e,ref])=>{if(!c.signal.aborted){setRisk(r);setExpenses(e);setReference(ref);}})
    .catch(()=>{if(!c.signal.aborted){setError("Operations information could not be verified. It is not safe to assume there are no exceptions.");setReference(null);}})
    .finally(()=>{if(!c.signal.aborted)setLoading(false)});
  return()=>c.abort();
 },[companyId,branch,approver,generation]);
 const record=(e:FormEvent)=>{e.preventDefault();if(branch&&writer)void op.send(endpoint("expenses",companyId,branch),{categoryCode:category,description,amountUGX:Number(amount)});};
 const review=(e:FormEvent)=>{e.preventDefault();const item=expenses.find(x=>x.id===reviewId&&x.mayReview);if(item&&approver&&active)void op.send(endpoint("expenses/"+item.id+"/review",companyId,item.branch_id),{decision,reason:reviewReason});};
 const transfer=(e:FormEvent)=>{e.preventDefault();if(approver&&active&&confirmed)void op.send(endpoint("stock-transfer",companyId),{sourceLocationId:source,destinationLocationId:destination,productId:product,quantity:Number(quantity),confirmed,reason});};
 return <section id="workspace-operations-controls" style={box} tabIndex={-1}>
  <h2>Operations controls</h2><p>Review financial and inventory exceptions using current business records. A signal requires investigation; it is not a finding of fraud.</p>
  <fieldset disabled={op.locked} style={{border:0,padding:0}}>
   <BranchPicker branches={branches} branch={branch} setBranch={b=>{setBranch(b);setReviewId("");}} all/>
   <button type="button" disabled={loading} onClick={()=>refresh(x=>x+1)}>Refresh</button>
  </fieldset>
  {loading&&<p role="status">Checking records…</p>}{error&&<p role="alert">{error}</p>}
  {risk&&<><p>Checked {new Date(risk.asOf).toLocaleString("en-UG",{timeZone:"Africa/Kampala"})} · {risk.scope.level==="BRANCH"?"Branch scope":"Company scope"}</p>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:10}}>
      {risk.signals.map(s=><article key={s.code} style={{...box,padding:12,marginBottom:0}}><strong>{s.count}</strong><div>{s.label}</div>{s.amountUGX!==undefined&&<div>{fmt(s.amountUGX)}</div>}<small>{s.count>0?(s.severity==="HIGH"?"Priority review":"Needs attention"):"None found"}</small></article>)}
    </div><small>Values may overlap; do not add them. Pending-payment age threshold: 30 minutes.</small></>}
  <h3>Expense control</h3><p>Record an expense and route it to a different authorized reviewer. Approval does not pay money or post a journal.</p>
  {writer&&<form onSubmit={record} style={fields}><fieldset disabled={op.locked||!branch} style={{...fields,border:0,padding:0}}>
    <label>Category code<input required pattern="[A-Za-z0-9_]{2,32}" value={category} onChange={e=>setCategory(e.target.value)} style={field} placeholder="RENT"/></label>
    <label>Description<input required minLength={4} maxLength={240} value={description} onChange={e=>setDescription(e.target.value)} style={field}/></label>
    <label>Amount (UGX)<input required type="number" min={1} step={1} value={amount} onChange={e=>setAmount(e.target.value)} style={field}/></label>
    <button type="submit">Record for independent review</button>
   </fieldset>{!branch&&<small>Select the expense branch to record an expense.</small>}</form>}
  {expenses.length>0&&<div style={{maxHeight:280,overflow:"auto",marginTop:10}}>
   {expenses.map(e=><div key={e.id} style={{padding:10,borderBottom:"1px solid var(--workspace-border)"}}><strong>{e.expense_reference} · {fmt(e.amount)}</strong><p>{e.category_code} · {e.description} · {e.status}</p>{e.mayReview&&<button type="button" disabled={op.locked} onClick={()=>setReviewId(e.id)}>Review</button>}</div>)}
  </div>}
  {approver&&active&&reviewId&&<form onSubmit={review} style={fields}><fieldset disabled={op.locked} style={{...fields,border:0,padding:0}}>
   <strong>Review {expenses.find(e=>e.id===reviewId)?.expense_reference}</strong>
   <label>Decision<select value={decision} onChange={e=>setDecision(e.target.value)} style={field}><option>APPROVED</option><option>VOIDED</option></select></label>
   <label>Evidence or reason<input required minLength={4} maxLength={240} value={reviewReason} onChange={e=>setReviewReason(e.target.value)} style={field}/></label>
   <button type="submit">Confirm independent review</button></fieldset></form>}
  {approver&&active&&<><h3>Internal stock transfer</h3><p>Record a completed physical handoff between active locations. This moves stock units, not money.</p>
    <form onSubmit={transfer} style={fields}><fieldset disabled={op.locked||!reference} style={{...fields,border:0,padding:0}}>
    <label>Product<select required value={product} onChange={e=>setProduct(e.target.value)} style={field}><option value="">Select product</option>{reference?.products.map(p=><option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}</select></label>
    <label>Source<select required value={source} onChange={e=>setSource(e.target.value)} style={field}><option value="">Select source</option>{reference?.locations.map(l=><option key={l.id} value={l.id}>{l.branch_name} · {l.name}</option>)}</select></label>
    <label>Destination<select required value={destination} onChange={e=>setDestination(e.target.value)} style={field}><option value="">Select destination</option>{reference?.locations.filter(l=>l.id!==source).map(l=><option key={l.id} value={l.id}>{l.branch_name} · {l.name}</option>)}</select></label>
    <label>Units<input required type="number" min={1} max={10000} step={1} value={quantity} onChange={e=>setQuantity(e.target.value)} style={field}/></label>
    <label>Reason<input required minLength={4} maxLength={240} value={reason} onChange={e=>setReason(e.target.value)} style={field}/></label>
    <label><input required type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Physical receipt and count confirmed at destination.</label>
    <button type="submit" disabled={source===destination}>Record stock transfer</button>
    </fieldset></form></>}
  <Feedback op={op}/>
 </section>;
}

export function CashDeskPanel({companyId,branches,role,areas}:{companyId:string;branches:Branch[];role:string;areas:string[]}){
 const [branch,setBranch]=useState(""),[area,setArea]=useState(""),[drawers,setDrawers]=useState<Drawer[]>([]),[sessions,setSessions]=useState<CashSession[]>([]),[error,setError]=useState(""),[generation,refresh]=useState(0);
 const [drawer,setDrawer]=useState(""),[session,setSession]=useState(""),[count,setCount]=useState(""),[opening,setOpening]=useState(""),[reason,setReason]=useState(""),[action,setAction]=useState("approve");
 const op=useOperation(()=>{refresh(x=>x+1);setOpening("");setCount("");setSession("");setReason("");});
 const selected=sessions.find(s=>s.id===session);
 const mayReview=["OWNER","ADMIN","MANAGER"].includes(role);
 useEffect(()=>{
  if(!branch||!area)return;const c=new AbortController();setError("");
  Promise.all([get<Drawer[]>(endpoint("cash/accounts",companyId,branch,area),c.signal),get<CashSession[]>(endpoint("cash/sessions",companyId,branch,area),c.signal)])
   .then(([d,s])=>{if(!c.signal.aborted){setDrawers(d.filter(x=>x.status==="ACTIVE"&&x.account_type==="CASH_DRAWER"));setSessions(s.filter(x=>["OPEN","SUBMITTED","DISPUTED"].includes(x.status)));}})
   .catch(()=>{if(!c.signal.aborted){setDrawers([]);setSessions([]);setError("Cash desk records unavailable. Check branch and work-area permissions.");}});
  return()=>c.abort();
 },[companyId,branch,area,generation]);
 function reset(){setDrawers([]);setSessions([]);setDrawer("");setSession("");setError("");}
 return <section id="workspace-cash-desk" style={box} tabIndex={-1}><h2>Cash desk</h2><p>Open a cash drawer, submit a counted balance and obtain an independent review. Retail and Mobile Money remain separate.</p>
 <fieldset disabled={op.locked} style={{border:0,...fields,padding:0}}>
  <BranchPicker branches={branches} branch={branch} setBranch={v=>{reset();setBranch(v);}}/>
  <label>Work area<select value={area} onChange={e=>{reset();setArea(e.target.value);}} style={field}><option value="">Select work area</option>{areas.map(a=><option key={a} value={a}>{a.replace("_"," ")}</option>)}</select></label>
 </fieldset>
 {error&&<p role="alert">{error}</p>}
 <form style={fields} onSubmit={e=>{e.preventDefault();void op.send(endpoint("cash/sessions",companyId,branch,area),{cashAccountId:drawer,openingAmount:Number(opening),reason:"Cash physically counted at opening"});}}>
  <fieldset disabled={op.locked||!branch||!area} style={{...fields,border:0,padding:0}}>
   <label>Cash drawer<select required value={drawer} onChange={e=>setDrawer(e.target.value)} style={field}><option value="">Select drawer</option>{drawers.map(d=><option key={d.id} disabled={sessions.some(s=>s.cash_account_id===d.id)} value={d.id}>{d.display_name}</option>)}</select></label>
   <label>Opening cash (UGX)<input required type="number" min={0} step={1} value={opening} onChange={e=>setOpening(e.target.value)} style={field}/></label>
   <button type="submit">Open drawer</button>
  </fieldset></form>
 <h3>Unresolved sessions</h3>
 <form style={fields} onSubmit={e=>{e.preventDefault();if(!selected)return;const path="cash/sessions/"+selected.id+(selected.status==="OPEN"?"/submit":"/review");void op.send(endpoint(path,companyId,branch,area),selected.status==="OPEN"?{countedClosingAmount:Number(count),reason}:{action:selected.status==="DISPUTED"?"resolve":action,reason});}}>
  <fieldset disabled={op.locked||!branch||!area} style={{...fields,border:0,padding:0}}>
   <label>Session<select required value={session} onChange={e=>{setSession(e.target.value);setCount("");setReason("");}} style={field}><option value="">Select session</option>{sessions.map(s=><option key={s.id} value={s.id}>{s.cash_account_name} · {s.status}</option>)}</select></label>
   {selected&&<><p>Expected: {fmt(selected.expected_closing_amount)}{selected.difference_amount!==null?" · Difference: "+fmt(selected.difference_amount):""}</p>
    {selected.status==="OPEN"?<label>Counted cash (UGX)<input required type="number" min={0} step={1} value={count} onChange={e=>setCount(e.target.value)} style={field}/></label>:mayReview&&selected.status==="SUBMITTED"?<label>Review<select value={action} onChange={e=>setAction(e.target.value)} style={field}><option value="approve">Approve matched cash</option><option value="dispute">Dispute discrepancy</option></select></label>:null}
    <label>Reason or evidence<input required minLength={4} maxLength={240} value={reason} onChange={e=>setReason(e.target.value)} style={field}/></label>
    <button type="submit" disabled={selected.status!=="OPEN"&&!mayReview||selected.status==="DISPUTED"&&!["OWNER","ADMIN"].includes(role)}>{selected.status==="OPEN"?"Submit physical count":selected.status==="DISPUTED"?"Resolve documented dispute":"Record independent review"}</button>
    </>}
  </fieldset></form><Feedback op={op}/>
 </section>;
}
