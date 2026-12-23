"use client";

import {useEffect, useRef, useState, type FormEvent} from "react";

type Product={id:string;name:string;sku:string;selling_amount:number;status:string};
type Session={id:string;cash_account_name:string;branch_id:string;status:string;work_area:string};
type Attempt={key:string;query:string;body:string};
const money=(amount:number)=>new Intl.NumberFormat("en-UG",{style:"currency",currency:"UGX",maximumFractionDigits:0}).format(amount);
const control={display:"block",width:"100%",padding:10,borderRadius:8,border:"1px solid var(--workspace-border)"};
const options=(companyId:string,branchId:string)=>new URLSearchParams({companyId,branchId,workArea:"RETAIL"}).toString();
async function rows<T>(url:string,signal:AbortSignal):Promise<T[]>{
  const r=await fetch(url,{credentials:"same-origin",cache:"no-store",signal});
  if(!r.ok)throw Error("Unable to load checkout");
  const body=await r.json();
  if(!Array.isArray(body.data))throw Error("Invalid response");
  return body.data;
}
export default function RetailCheckoutPanel({companyId,branches}:{companyId:string;branches:Array<{id:string;name:string}>}){
  const [branch,setBranch]=useState("");
  const [session,setSession]=useState("");
  const [products,setProducts]=useState<Product[]>([]);
  const [sessions,setSessions]=useState<Session[]>([]);
  const [cart,setCart]=useState<Record<string,number>>({});
  const [phone,setPhone]=useState("");
  const [requested,setRequested]=useState(false);
  const [cash,setCash]=useState(false);
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(false);
  const [message,setMessage]=useState("");
  const [receipt,setReceipt]=useState<{receiptNumber:string;totalAmount:number}|null>(null);
  const [pending,setPending]=useState<Attempt|null>(null);
  const active=useRef(false);
  const validBranch=branches.some(b=>b.id===branch)?branch:"";
  useEffect(()=>{
    if(!validBranch)return;
    const controller=new AbortController();
    setLoading(true);
    Promise.all([rows<Product>("/api/otyapoint/retail/products?"+options(companyId,validBranch),controller.signal),
      rows<Session>("/api/otyapoint/retail/sessions?"+options(companyId,validBranch),controller.signal)])
      .then(([p,s])=>{if(controller.signal.aborted)return;setProducts(p.filter(x=>x.status==="ACTIVE"));setSessions(s.filter(x=>x.status==="OPEN"&&x.work_area==="RETAIL"&&x.branch_id===validBranch));})
      .catch(()=>{if(!controller.signal.aborted)setMessage("Checkout could not load. Check your branch assignment and try again.");})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
    return ()=>controller.abort();
  },[companyId,validBranch]);
  const lines=products.filter(p=>cart[p.id]>0).map(p=>({productId:p.id,quantity:cart[p.id],name:p.name,price:p.selling_amount}));
  const total=lines.reduce((sum,p)=>sum+p.quantity*p.price,0);
  const locked=busy||pending!==null;
  const canSubmit=!!validBranch&&!!session&&lines.length>0&&cash&&(!phone||requested)&&(!requested||!!phone);
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(active.current||(!pending&&!canSubmit))return;
    active.current=true;setBusy(true);setMessage("");setReceipt(null);
    // Same payload and key for all retries. After uncertain response never create a new sale here.
    const attempt=pending??{key:crypto.randomUUID(),query:options(companyId,validBranch),
      body:JSON.stringify({paymentMethod:"CASH",cashSessionId:session,expectedTotalAmount:total,items:lines.map(({productId,quantity})=>({productId,quantity})),...(requested?{customerPhone:phone.trim(),customerReceiptRequested:true}:{})})};
    setPending(attempt);
    try{
      const response=await fetch("/api/otyapoint/retail/sales?"+attempt.query,{method:"POST",credentials:"same-origin",cache:"no-store",
        headers:{"content-type":"application/json","idempotency-key":attempt.key},body:attempt.body,signal:AbortSignal.timeout(20000)});
      if(response.status===201){
        const data=(await response.json()).data;
        if(typeof data?.receiptNumber!=="string"||!Number.isSafeInteger(data.totalAmount))throw Error("Unknown response");
        setReceipt({receiptNumber:data.receiptNumber,totalAmount:data.totalAmount});
        setMessage("Sale completed. If the provided number matches an eligible account, the receipt appears automatically.");
        setPending(null);setCart({});setCash(false);setPhone("");setRequested(false);
      }else if(!pending && response.status===409 && (await response.json().catch(()=>null))?.error==="sale_price_changed"){
        setMessage("The catalogue price changed before the sale. No sale was recorded. Reload the catalogue and reconfirm the cash amount.");
        setPending(null);setCash(false);setCart({});setSession("");setBranch("");setProducts([]);setSessions([]);
      }else if(!pending && [400,401,403,404,422].includes(response.status)){
        // Definitive rejection before any commit; never unlock an uncertain earlier attempt.
        setMessage("Sale not accepted. Check the cash session, product quantities, phone and permissions.");setPending(null);
      }else{
        setMessage("Sale not confirmed. Retry this exact sale; do not enter a second sale. If unresolved, contact a supervisor with the reference below.");
      }
    }catch{setMessage("Connection interrupted. Retry this exact sale without changing items or accepting cash again.");}
    finally{active.current=false;setBusy(false)}
  }
  return <section id="workspace-retail-checkout" tabIndex={-1} style={{border:"1px solid var(--workspace-border)",borderRadius:16,padding:20,marginBottom:16}}>
    <h2>Retail checkout</h2>
    <p>Record a cash sale. If the customer requests a digital receipt, enter their verified Otya phone number. Do not ask for a PIN or verification code.</p>
    <form onSubmit={save} style={{display:"grid",gap:12,maxWidth:640}}>
      <fieldset disabled={locked} style={{border:0,padding:0,display:"grid",gap:12}}>
        <label>Branch<select required style={control} value={validBranch} onChange={e=>{setBranch(e.target.value);setSession("");setCart({});setProducts([]);setSessions([]);setMessage("");}}><option value="">Select branch</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label>Open cash session<select required disabled={loading} style={control} value={session} onChange={e=>setSession(e.target.value)}><option value="">Select drawer</option>{sessions.map(s=><option key={s.id} value={s.id}>{s.cash_account_name}</option>)}</select></label>
        {loading&&<p role="status">Loading catalogue…</p>}
        <div style={{display:"grid",gap:8,maxHeight:300,overflowY:"auto"}}>
          {products.map(p=><label key={p.id} style={{display:"grid",gridTemplateColumns:"1fr auto 76px",gap:8,alignItems:"center"}}><span>{p.name}<small style={{display:"block"}}>{p.sku}</small></span><span>{money(p.selling_amount)}</span><input aria-label={"Quantity for "+p.name} type="number" min={0} max={10000} step={1} value={cart[p.id]||0} onChange={e=>{const n=Number(e.target.value);if(Number.isSafeInteger(n)&&n>=0&&n<=10000)setCart(old=>({...old,[p.id]:n}));}} style={control}/></label>)}
        </div>
        <strong>Cash amount to confirm: {money(total)}</strong>
        <label><input type="checkbox" checked={requested} onChange={e=>{setRequested(e.target.checked);if(!e.target.checked)setPhone("");}}/> Customer requests automatic digital receipt</label>
        {requested&&<label>Customer verified phone number<input required type="tel" autoComplete="off" spellCheck={false} maxLength={32} style={control} value={phone} onChange={e=>setPhone(e.target.value)}/></label>}
        <label><input type="checkbox" checked={cash} onChange={e=>setCash(e.target.checked)}/> Cash received for this purchase</label>
      </fieldset>
      <button type="submit" disabled={busy||(!pending&&!canSubmit)}>{busy?"Processing…":pending?"Retry exact sale":"Complete cash sale"}</button>
    </form>
    {pending&&<p>Pending reference: <code>{pending.key}</code>. Keep this screen open until resolved.</p>}
    {message&&<p role="status">{message}</p>}
    {receipt&&<div><strong>Receipt {receipt.receiptNumber}</strong><p>Recorded total: {money(receipt.totalAmount)}</p></div>}
  </section>;
}
