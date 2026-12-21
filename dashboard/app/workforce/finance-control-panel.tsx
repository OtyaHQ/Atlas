"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, Wallet, ClipboardCheck } from "lucide-react";

type Envelope<T>={data?:T;error?:string};
type FinanceOverview={
 currency:"UGX";branchId:string|null;
 expenses:{total:number;awaitingApproval:number;approved:number;voided:number;approvedAmountUGX:number;awaitingApprovalAmountUGX:number};
 purchases:{total:number;drafts:number;approved:number;partiallyReceived:number;received:number;committedAmountUGX:number};
 reconciliations:{total:number;unresolved:number;approved:number;rejected:number;unresolvedDifferenceUGX:number};
 journals:{total:number;posted:number;drafts:number;reversed:number;postedDebitsUGX:number;postedCreditsUGX:number;unbalancedPosted:number};
 payments:{total:number;pending:number;unknown:number;failed:number;succeeded:number;succeededAmountUGX:number;unresolvedAmountUGX:number};
 cashAccounts:{total:number;active:number;suspended:number;closed:number};
 cashSessions:{total:number;openOrDisputed:number;closed:number;pendingCashDifferenceUGX:number};
 suppliers:{total:number;active:number;blocked:number};
 commissions:{total:number;earnedUGX:number;pendingUGX:number;reversedUGX:number};
 sales:{total:number;completedSalesUGX:number};
};
type FinanceRecord=Record<string,string|number|null|undefined>;
const KINDS=[
  ["expenses","Expenses"],
  ["purchases","Purchase orders"],
  ["reconciliations","Reconciliations"],
  ["journals","Journal entries"],
  ["payments","Payments"],
  ["cash-sessions","Cash sessions"],
  ["suppliers","Suppliers"],
];
const amount=(value?:number|null)=>new Intl.NumberFormat("en-UG",{style:"currency",currency:"UGX",maximumFractionDigits:0}).format(Number(value??0));
const date=(value?:string|null)=>{if(!value)return "—";const parsed=new Date(value);return Number.isNaN(parsed.getTime())?value:parsed.toLocaleString();};
const stateClass=(value?:string)=>value==="APPROVED"||value==="POSTED"||value==="SUCCEEDED"||value==="CLOSED"||value==="ACTIVE"?"badge green":["DRAFT","RECORDED","OPEN","SUBMITTED","PENDING","UNKNOWN","DISPUTED"].includes(value??"")?"badge amber":["FAILED","REJECTED","VOIDED","REVERSED","BLOCKED","CANCELLED"].includes(value??"")?"badge red":"badge";
async function apiGet<T>(endpoint:string,view:string,companyId:string,extras:Record<string,string>={}):Promise<T>{
  const query=new URLSearchParams({view,companyId,...extras});
  const response=await fetch(endpoint+"?"+query.toString(),{method:"GET",credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}});
  const body=await response.json().catch(()=>({})) as Envelope<T>;
  if(!response.ok||body.data===undefined||body.data===null)throw new Error(body.error||"finance_read_failed");
  return body.data as T;
}
function value(row:FinanceRecord,key:string){return row[key]===undefined||row[key]===null?"—":String(row[key]);}
function referenceLabel(row:FinanceRecord){return [row.has_provider_reference?"Provider":null,row.has_external_reference?"External":null].filter(Boolean).join(" / ")||"—";}
// Keep the shared view usable by both existing browser shells during migration.
export default function FinanceControlPanel(props:{companyId:string;endpoint?:string}){
  return <CompanyFinancePanel key={props.companyId} {...props}/>;
}
function CompanyFinancePanel({companyId,endpoint="/api/otya/workforce"}:{companyId:string;endpoint?:string}){
  const [overview,setOverview]=useState<FinanceOverview|null>(null);
  const [kind,setKind]=useState("expenses");
  const [records,setRecords]=useState<FinanceRecord[]>([]);
  const [loading,setLoading]=useState(true);
  const [recordsLoading,setRecordsLoading]=useState(false);
  const [overviewError,setOverviewError]=useState("");
  const [recordsError,setRecordsError]=useState("");
  const [recordKind,setRecordKind]=useState("");
  const overviewRequest=useRef(0);
  const recordsRequest=useRef(0);
  const [updatedAt,setUpdatedAt]=useState<string|null>(null);

  const loadOverview=useCallback(async()=>{
    if(!companyId)return;
    const request=++overviewRequest.current;
    setLoading(true);setOverviewError("");setOverview(null);
    try{
      const result=await apiGet<FinanceOverview>(endpoint,"finance-overview",companyId);
      // Do not show zero balances for malformed or missing upstream totals.
      const required:Record<string,string[]>={
        expenses:["approvedAmountUGX","approved","awaitingApproval"],
        purchases:["committedAmountUGX","approved","partiallyReceived"],
        reconciliations:["unresolvedDifferenceUGX","unresolved"],
        payments:["unresolvedAmountUGX","pending","unknown","succeeded","failed","succeededAmountUGX"],
        journals:["drafts","posted","unbalancedPosted"],cashSessions:["openOrDisputed","pendingCashDifferenceUGX"],
        suppliers:["blocked","active"],sales:["completedSalesUGX","total"],
        commissions:["earnedUGX","pendingUGX"],cashAccounts:["active","suspended","closed"],
      };
      if(!result||typeof result!=="object"||result.currency!=="UGX"||Object.entries(required).some(([group,fields])=>{
        const values=(result as unknown as Record<string,Record<string,unknown>>)[group];
        return !values||fields.some(field=>typeof values[field]!=="number"||!Number.isFinite(values[field]));
      }))throw new Error("finance_overview_invalid");
      if(request===overviewRequest.current){setOverview(result);setUpdatedAt(new Date().toISOString());}
    }catch{
      if(request===overviewRequest.current)setOverviewError("Finance overview is unavailable. Refresh to try again.");
    }finally{if(request===overviewRequest.current)setLoading(false);}
  },[companyId,endpoint]);
  const loadRecords=useCallback(async()=>{
    if(!companyId)return;
    const request=++recordsRequest.current;
    setRecordsLoading(true);setRecordsError("");setRecords([]);setRecordKind(kind);
    try{
      const rows=await apiGet<FinanceRecord[]>(endpoint,"finance-records",companyId,{kind});
      if(!Array.isArray(rows)||rows.some(row=>!row||typeof row!=="object"))throw new Error("finance_records_invalid");
      if(request===recordsRequest.current)setRecords(rows);
    }catch{
      if(request===recordsRequest.current)setRecordsError("Finance records are unavailable. Refresh to try again.");
    }finally{if(request===recordsRequest.current)setRecordsLoading(false);}
  },[companyId,kind,endpoint]);
  useEffect(()=>{void loadOverview();return()=>{overviewRequest.current++;};},[loadOverview]);
  useEffect(()=>{void loadRecords();return()=>{recordsRequest.current++;};},[loadRecords]);
  const visibleRecords=recordKind===kind?records:[];
  const visibleRecordsLoading=recordKind!==kind||recordsLoading;

  return <div className="governance-stack">
    {overviewError?<div className="message error" role="alert">{overviewError}</div>:null}
    {overview?<>
    <p className="form-hint">{overview.branchId?"Reporting scope: assigned branch. Some company-level measures (such as suppliers) are not branch-limited.":"Reporting scope: company."}</p>
    <div className="grid-4">
      <div className="stat"><div className="stat-label">Approved expenses</div><div className="stat-value">{amount(overview?.expenses.approvedAmountUGX)}</div><div className="stat-foot">{overview?.expenses.approved??0} approved · {overview?.expenses.awaitingApproval??0} awaiting review</div></div>
      <div className="stat"><div className="stat-label">Committed purchase orders</div><div className="stat-value">{amount(overview?.purchases.committedAmountUGX)}</div><div className="stat-foot">{overview?.purchases.approved??0} approved · {overview?.purchases.partiallyReceived??0} partially received</div></div>
      <div className="stat"><div className="stat-label">Unresolved reconciliation difference</div><div className="stat-value">{amount(overview?.reconciliations.unresolvedDifferenceUGX)}</div><div className="stat-foot">{overview?.reconciliations.unresolved??0} open/submitted/rejected sessions</div></div>
      <div className="stat"><div className="stat-label">Unresolved payment value</div><div className="stat-value">{amount(overview?.payments.unresolvedAmountUGX)}</div><div className="stat-foot">{overview?.payments.pending??0} pending · {overview?.payments.unknown??0} unknown</div></div>
    </div>

    <section className="panel">
      <div className="panel-head"><div><h2>Financial control exceptions</h2><p>Use these counts to identify records needing review. They are not a substitute for bank statements or monthly close.</p></div><ClipboardCheck size={18}/></div>
      <div className="grid-4">
        <div className="stat"><div className="stat-label">Draft journal entries</div><div className="stat-foot">Posted journal controls</div><div className="stat-value">{overview?.journals.drafts??"—"}</div><div className="stat-foot">{overview?.journals.posted??0} posted</div></div>
        <div className="stat"><div className="stat-label">Posted journal imbalance</div><div className="stat-value">{overview?.journals.unbalancedPosted??"—"}</div><div className="stat-foot">Expected zero</div></div>
        <div className="stat"><div className="stat-label">Open or disputed cash sessions</div><div className="stat-value">{overview?.cashSessions.openOrDisputed??"—"}</div><div className="stat-foot">{amount(overview?.cashSessions.pendingCashDifferenceUGX)} submitted/disputed difference</div></div>
        <div className="stat"><div className="stat-label">Blocked suppliers</div><div className="stat-value">{overview?.suppliers.blocked??"—"}</div><div className="stat-foot">{overview?.suppliers.active??0} active suppliers</div></div>
      </div>
      <div className="grid-4 finance-secondary">
        <div className="stat"><div className="stat-label">Completed retail sales</div><div className="stat-value">{amount(overview?.sales.completedSalesUGX)}</div><div className="stat-foot">{overview?.sales.total??0} sales records</div></div>
        <div className="stat"><div className="stat-label">Earned commissions</div><div className="stat-value">{amount(overview?.commissions.earnedUGX)}</div><div className="stat-foot">{amount(overview?.commissions.pendingUGX)} pending</div></div>
        <div className="stat"><div className="stat-label">Active cash/bank/float accounts</div><div className="stat-value">{overview?.cashAccounts.active??"—"}</div><div className="stat-foot">{overview?.cashAccounts.suspended??0} suspended · {overview?.cashAccounts.closed??0} closed</div></div>
        <div className="stat"><div className="stat-label">Payment outcomes</div><div className="stat-value">{overview?.payments.succeeded??"—"}</div><div className="stat-foot">{overview?.payments.failed??0} failed · {amount(overview?.payments.succeededAmountUGX)} succeeded value</div></div>
      </div>
    </section>

    </>:null}
    <section className="panel">
      <div className="panel-head"><div><h2>Finance records</h2><p>Read-only company-scoped records. Sensitive provider references and customer identifiers are not shown here.</p></div><Wallet size={18}/></div>
      <div className="toolbar">
        <div className="field"><label htmlFor="financeRecordType">Record type</label><select className="input" id="financeRecordType" value={kind} onChange={e=>setKind(e.target.value)}>{KINDS.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div>
        <button className="button" onClick={()=>{void loadOverview();void loadRecords();}} disabled={loading||recordsLoading}><RefreshCw size={13}/> Refresh reports</button>
      </div>
      {kind==="expenses"?<div className="table-wrap"><table><thead><tr><th>Expense</th><th>Branch</th><th>Description</th><th>Amount</th><th>Status</th><th>Recorded</th></tr></thead><tbody>{visibleRecords.map(row=><tr key={String(row.id)}><td>{value(row,"expense_reference")}<br/><small>{value(row,"category_code")}</small></td><td>{value(row,"branch_name")}</td><td>{value(row,"description")}</td><td>{amount(Number(row.amount??0))}</td><td><span className={stateClass(String(row.status))}>{value(row,"status")}</span></td><td>{date(String(row.created_at??""))}</td></tr>)}</tbody></table></div>:null}
      {kind==="purchases"?<div className="table-wrap"><table><thead><tr><th>Purchase order</th><th>Supplier</th><th>Branch</th><th>Subtotal</th><th>Tax</th><th>Total</th><th>Status</th></tr></thead><tbody>{visibleRecords.map(row=><tr key={String(row.id)}><td>{value(row,"order_number")}</td><td>{value(row,"supplier_name")}</td><td>{value(row,"branch_name")}</td><td>{amount(Number(row.subtotal_amount??0))}</td><td>{amount(Number(row.tax_amount??0))}</td><td>{amount(Number(row.total_amount??0))}</td><td><span className={stateClass(String(row.status))}>{value(row,"status")}</span></td></tr>)}</tbody></table></div>:null}
      {kind==="reconciliations"?<div className="table-wrap"><table><thead><tr><th>Business date</th><th>Branch</th><th>Type</th><th>Expected</th><th>Counted</th><th>Difference</th><th>Items</th><th>Status</th></tr></thead><tbody>{visibleRecords.map(row=><tr key={String(row.id)}><td>{value(row,"business_date")}</td><td>{value(row,"branch_name")}</td><td>{value(row,"reconciliation_type")} {row.provider_code?"/ "+String(row.provider_code):""}</td><td>{amount(Number(row.expected_amount??0))}</td><td>{amount(Number(row.counted_amount??0))}</td><td>{amount(Number(row.difference_amount??0))}</td><td>{value(row,"item_count")}</td><td><span className={stateClass(String(row.status))}>{value(row,"status")}</span></td></tr>)}</tbody></table></div>:null}
      {kind==="journals"?<div className="table-wrap"><table><thead><tr><th>Entry</th><th>Source</th><th>Description</th><th>Debits</th><th>Credits</th><th>Difference</th><th>Status</th><th>Posted</th></tr></thead><tbody>{visibleRecords.map(row=><tr key={String(row.id)}><td>{value(row,"entry_number")}</td><td>{value(row,"source_type")}</td><td>{value(row,"description")}</td><td>{amount(Number(row.debit_total??0))}</td><td>{amount(Number(row.credit_total??0))}</td><td>{amount(Number(row.difference??0))}</td><td><span className={stateClass(String(row.status))}>{value(row,"status")}</span></td><td>{date(String(row.posted_at??""))}</td></tr>)}</tbody></table></div>:null}
      {kind==="payments"?<div className="table-wrap"><table><thead><tr><th>Created</th><th>Provider</th><th>Type</th><th>Operation</th><th>Amount</th><th>Fee</th><th>Commission</th><th>References</th><th>Status</th></tr></thead><tbody>{visibleRecords.map(row=><tr key={String(row.id)}><td>{date(String(row.created_at??""))}</td><td>{value(row,"provider_code")}</td><td>{value(row,"source_type")}</td><td>{value(row,"operation_type")}</td><td>{amount(Number(row.amount??0))}</td><td>{amount(Number(row.fee_amount??0))}</td><td>{amount(Number(row.commission_amount??0))}</td><td>{referenceLabel(row)}</td><td><span className={stateClass(String(row.status))}>{value(row,"status")}</span></td></tr>)}</tbody></table></div>:null}
      {kind==="cash-sessions"?<div className="table-wrap"><table><thead><tr><th>Opened</th><th>Branch</th><th>Cash account</th><th>Work area</th><th>Opening</th><th>Expected</th><th>Counted</th><th>Difference</th><th>Status</th></tr></thead><tbody>{visibleRecords.map(row=><tr key={String(row.id)}><td>{date(String(row.opened_at??""))}</td><td>{value(row,"branch_name")}</td><td>{value(row,"cash_account_name")}</td><td>{value(row,"work_area")}</td><td>{amount(Number(row.opening_amount??0))}</td><td>{amount(Number(row.expected_closing_amount??0))}</td><td>{amount(Number(row.counted_closing_amount??0))}</td><td>{amount(Number(row.difference_amount??0))}</td><td><span className={stateClass(String(row.status))}>{value(row,"status")}</span></td></tr>)}</tbody></table></div>:null}
      {kind==="suppliers"?<div className="table-wrap"><table><thead><tr><th>Supplier reference</th><th>Supplier</th><th>Status</th><th>Created</th><th>Updated</th></tr></thead><tbody>{visibleRecords.map(row=><tr key={String(row.id)}><td>{value(row,"supplier_ref")}</td><td>{value(row,"display_name")}</td><td><span className={stateClass(String(row.status))}>{value(row,"status")}</span></td><td>{date(String(row.created_at??""))}</td><td>{date(String(row.updated_at??""))}</td></tr>)}</tbody></table></div>:null}
      {visibleRecordsLoading?<div className="empty" role="status">Loading finance records…</div>:recordsError?<div className="message error" role="alert">{recordsError}</div>:!visibleRecords.length?<div className="empty">No records in this category yet.</div>:null}
      <div className="form-hint">Amounts are stored in whole Ugandan shillings (UGX). Approved expenses, committed purchase orders and completed sales are different measures. Posted debit/credit totals are not profit, and this screen does not infer a bank balance.</div>
    </section>
    <div className="toolbar"><p className="form-hint">Read-only oversight for Owner, Admin, Accountant and Auditor roles. Mutations remain in the existing operational and accounting approval workflows.{overview&&updatedAt?" Last updated "+date(updatedAt)+".":""}</p><button className="button" onClick={()=>{void loadOverview();void loadRecords();}} disabled={loading||recordsLoading}><RefreshCw size={13}/> Refresh</button></div>
    {loading?<div className="empty"><span className="spinner"/> Loading finance overview…</div>:null}
  </div>;
}
