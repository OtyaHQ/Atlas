"use client";

import { useState, type FormEvent } from "react";

export default function ReceiptPairingPanel({companyId, branches}: {
  companyId: string; branches: Array<{id: string; name: string}>;
}) {
  const [branch, setBranch] = useState("");
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const branchId = branches.some(b => b.id === branch) ? branch : "";
  async function link(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !branchId || !confirmed || !/^[0-9a-f]{32}$/.test(code.trim().toLowerCase())) return;
    setBusy(true); setMessage("");
    try {
      const query = new URLSearchParams({companyId, branchId});
      const response = await fetch("/api/otyapoint/receipt-pairings?" + query, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: {"content-type": "application/json"},
        body: JSON.stringify({receiptNumber: number.trim(), code: code.trim().toLowerCase(), confirmed: true}),
        signal: AbortSignal.timeout(15000),
      });
      if (response.status === 201 && (await response.json()).linked === true) {
        setMessage("Receipt linked. Ask the customer to refresh My Otya receipts.");
        setNumber(""); setCode(""); setConfirmed(false);
      } else {
        setMessage(response.status === 403 ? "Your assigned branch or work permissions do not allow this action."
          : response.status === 409 ? "Receipt or pairing code is unavailable, expired or already used. Check with the customer."
          : "Receipt linking is currently unavailable. Do not repeat the sale.");
        setCode(""); setConfirmed(false);
      }
    } catch {
      setMessage("Linking could not be confirmed. Ask the customer to refresh receipts before trying again. Do not repeat the sale.");
      setCode(""); setConfirmed(false);
    } finally { setBusy(false); }
  }
  return <section id="workspace-receipt-pairing" tabIndex={-1} style={{border:"1px solid var(--workspace-border)",borderRadius:16,padding:20,marginBottom:16}}>
    <h2>Link an Otya receipt</h2>
    <p>Optional. Confirm the completed transaction with the customer in person. Ask them for a new code from their Otya Client app. Never ask for their mobile money PIN or phone OTP.</p>
    <form onSubmit={link} style={{display:"grid",gap:12,maxWidth:480}}>
      <label>Branch<select required value={branchId} onChange={e=>setBranch(e.target.value)} disabled={busy} style={{display:"block",width:"100%"}}>
        <option value="">Select branch</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
      </select></label>
      <label>Otya receipt number<input required value={number} onChange={e=>setNumber(e.target.value)} maxLength={100} disabled={busy} style={{display:"block",width:"100%"}}/></label>
      <label>Customer pairing code<input required value={code} onChange={e=>setCode(e.target.value)} maxLength={32} autoComplete="off" spellCheck={false} disabled={busy} style={{display:"block",width:"100%"}}/></label>
      <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/> I confirmed the receipt belongs to the customer presenting this code.</label>
      <button type="submit" disabled={busy || !confirmed || !branchId}>{busy ? "Linking…" : "Link receipt"}</button>
    </form>
    {message && <p role="status">{message}</p>}
  </section>;
}
