"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Building2, ClipboardCheck, FileCheck2, FileText, Plus, RefreshCw, ShieldCheck } from "lucide-react";

type Envelope<T> = { data?: T; error?: string };

type GovernanceSummary = {
  legalProfile: {
    incorporation_status: string;
    ura_registration_status: string;
    pdpo_registration_status: string;
  };
  documents: { total: number; unverified: number; verified: number };
  obligations: { total: number; applicabilityUnverified: number; overdue: number; dueNext30Days: number };
  workforce: { employeeProfiles: number };
};
type LegalProfile = {
  registered_name?: string | null;
  legal_form: string;
  jurisdiction_code: string;
  incorporation_status: string;
  registration_reference?: string | null;
  incorporated_on?: string | null;
  registered_office?: string | null;
  incorporation_document_id?: string | null;
  ura_registration_status: string;
  ura_reference_hint?: string | null;
  ura_document_id?: string | null;
  pdpo_registration_status: string;
  pdpo_reference_hint?: string | null;
  pdpo_document_id?: string | null;
};
type GovernanceDocument = {
  id: string;
  document_type: string;
  title: string;
  issuing_authority?: string | null;
  reference_hint?: string | null;
  issued_on?: string | null;
  expires_on?: string | null;
  verification_status: "UNVERIFIED" | "VERIFIED" | "REJECTED";
  uploaded_by: string;
  verified_by?: string | null;
  verified_at?: string | null;
  verification_reason?: string | null;
};
type Obligation = {
  id: string;
  obligation_code: string;
  title: string;
  authority: string;
  category: string;
  applicability_status: "UNVERIFIED" | "APPLICABLE" | "NOT_APPLICABLE";
  workflow_status: "OPEN" | "IN_PROGRESS" | "FILED" | "NOT_APPLICABLE";
  due_on?: string | null;
  recurrence: string;
  responsible_membership_id?: string | null;
  responsible_name?: string | null;
  official_source_url?: string | null;
  evidence_document_id?: string | null;
  is_overdue?: number;
};
type ComplianceTemplate = {
  code: string;
  title: string;
  authority: string;
  category: string;
  dueOn?: string | null;
  recurrence: string;
  applicabilityNote: string;
  sourceUrl?: string | null;
};

const REGISTRATION_STATUSES = ["UNVERIFIED", "PENDING", "REGISTERED", "NOT_REGISTERED", "NOT_APPLICABLE"];
const LEGAL_FORMS = [
  ["UNKNOWN", "Not recorded"],
  ["COMPANY_LIMITED_BY_SHARES", "Company limited by shares"],
  ["COMPANY_LIMITED_BY_GUARANTEE", "Company limited by guarantee"],
  ["SOLE_PROPRIETORSHIP", "Sole proprietorship"],
  ["PARTNERSHIP", "Partnership"],
  ["NGO", "NGO"],
  ["OTHER", "Other"],
];
const DOCUMENT_TYPES = [
  ["CERTIFICATE_OF_INCORPORATION", "Certificate of incorporation"],
  ["MEMORANDUM_AND_ARTICLES", "Memorandum and articles"],
  ["BENEFICIAL_OWNERSHIP_REGISTER", "Beneficial ownership register"],
  ["SHARE_REGISTER", "Share register"],
  ["DIRECTOR_REGISTER", "Director register"],
  ["URA_TIN_CERTIFICATE", "URA TIN certificate"],
  ["TAX_RETURN", "Tax return"],
  ["PDPO_REGISTRATION_CERTIFICATE", "PDPO registration certificate"],
  ["PDPO_ANNUAL_COMPLIANCE_REPORT", "PDPO annual compliance report"],
  ["NSSF_EMPLOYER_CERTIFICATE", "NSSF employer certificate"],
  ["TRADING_LICENSE", "Trading licence"],
  ["BOARD_RESOLUTION", "Board resolution"],
  ["EMPLOYMENT_POLICY", "Employment policy"],
  ["STAFF_HANDBOOK", "Staff handbook"],
  ["CONTRACT", "Contract"],
  ["INSURANCE_CERTIFICATE", "Insurance certificate"],
  ["OTHER", "Other"],
];

async function apiGet<T>(view: string, companyId: string): Promise<T> {
  const url = new URLSearchParams({ view, companyId });
  const response = await fetch("/api/otya/workforce?" + url.toString(), {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  const body = await response.json().catch(() => ({})) as Envelope<T>;
  if (!response.ok) throw new Error(body.error || "governance_read_failed");
  return body.data as T;
}
async function apiPost<T>(companyId: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/otya/workforce", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ...body, companyId }),
  });
  const result = await response.json().catch(() => ({})) as Envelope<T>;
  if (!response.ok) throw new Error(result.error || "governance_action_failed");
  return (result.data ?? result) as T;
}
function dateLabel(value?: string | null): string {
  if (!value) return "No date set";
  const date = new Date(value + (value.length === 10 ? "T00:00:00" : ""));
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}
function badge(status?: string): string {
  if (status === "VERIFIED" || status === "REGISTERED" || status === "APPLICABLE" || status === "FILED") return "badge green";
  if (status === "UNVERIFIED" || status === "PENDING" || status === "IN_PROGRESS" || status === "OPEN") return "badge amber";
  if (status === "REJECTED" || status === "OVERDUE" || status === "NOT_REGISTERED") return "badge red";
  return "badge";
}

export default function CompanyGovernancePanel({
  companyId,
  role,
  userId,
}: {
  companyId: string;
  role: string;
  userId: string;
}) {
  const canWrite = role === "OWNER" || role === "ADMIN";
  const canFile = canWrite || role === "ACCOUNTANT";
  const canVerify = canWrite || role === "AUDITOR";
  const [summary, setSummary] = useState<GovernanceSummary | null>(null);
  const [profile, setProfile] = useState<LegalProfile>({
    legal_form: "UNKNOWN",
    jurisdiction_code: "UG",
    incorporation_status: "UNVERIFIED",
    ura_registration_status: "UNVERIFIED",
    pdpo_registration_status: "UNVERIFIED",
  });
  const [documents, setDocuments] = useState<GovernanceDocument[]>([]);
  const [obligations, setObligations] = useState<Obligation[]>([]);
  const [templates, setTemplates] = useState<ComplianceTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [reason, setReason] = useState("Initial company compliance review");
  const [storedFileId, setStoredFileId] = useState("");
  const [documentType, setDocumentType] = useState("OTHER");
  const [documentTitle, setDocumentTitle] = useState("");
  const [documentIssuer, setDocumentIssuer] = useState("");
  const [referenceHint, setReferenceHint] = useState("");
  const [issuedOn, setIssuedOn] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [obligationCode, setObligationCode] = useState("");
  const [obligationTitle, setObligationTitle] = useState("");
  const [obligationAuthority, setObligationAuthority] = useState("");
  const [obligationCategory, setObligationCategory] = useState("CORPORATE");
  const [obligationDueOn, setObligationDueOn] = useState("");
  const [obligationRecurrence, setObligationRecurrence] = useState("ONCE");
  const [obligationNotes, setObligationNotes] = useState("");
  const [obligationSourceUrl, setObligationSourceUrl] = useState("");
  const [evidenceSelections, setEvidenceSelections] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const verifiedDocuments = useMemo(
    () => documents.filter(document => document.verification_status === "VERIFIED"),
    [documents],
  );
  const existingCodes = useMemo(() => new Set(obligations.map(item => item.obligation_code)), [obligations]);

  const load = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    setError("");
    try {
      const [summaryData, profileData, documentRows, obligationRows, templateRows] = await Promise.all([
        apiGet<GovernanceSummary>("governance-summary", companyId),
        apiGet<LegalProfile | null>("legal-profile", companyId),
        apiGet<GovernanceDocument[]>("governance-documents", companyId),
        apiGet<Obligation[]>("compliance-obligations", companyId),
        apiGet<ComplianceTemplate[]>("compliance-templates", companyId),
      ]);
      setSummary(summaryData);
      if (profileData) setProfile({
        registered_name: profileData.registered_name ?? "",
        legal_form: profileData.legal_form ?? "UNKNOWN",
        jurisdiction_code: profileData.jurisdiction_code ?? "UG",
        incorporation_status: profileData.incorporation_status ?? "UNVERIFIED",
        registration_reference: profileData.registration_reference ?? "",
        incorporated_on: profileData.incorporated_on ?? "",
        registered_office: profileData.registered_office ?? "",
        incorporation_document_id: profileData.incorporation_document_id ?? "",
        ura_registration_status: profileData.ura_registration_status ?? "UNVERIFIED",
        ura_reference_hint: profileData.ura_reference_hint ?? "",
        ura_document_id: profileData.ura_document_id ?? "",
        pdpo_registration_status: profileData.pdpo_registration_status ?? "UNVERIFIED",
        pdpo_reference_hint: profileData.pdpo_reference_hint ?? "",
        pdpo_document_id: profileData.pdpo_document_id ?? "",
      });
      setDocuments(documentRows ?? []);
      setObligations(obligationRows ?? []);
      setTemplates(templateRows ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "governance_unavailable");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => { void load(); }, [load]);

  function applyTemplate(code: string) {
    setSelectedTemplate(code);
    const selected = templates.find(item => item.code === code);
    if (!selected) return;
    setObligationCode(selected.code);
    setObligationTitle(selected.title);
    setObligationAuthority(selected.authority);
    setObligationCategory(selected.category);
    setObligationDueOn(selected.dueOn ?? "");
    setObligationRecurrence(selected.recurrence);
    setObligationNotes(selected.applicabilityNote);
    setObligationSourceUrl(selected.sourceUrl ?? "");
  }

  async function saveLegalProfile(event: FormEvent) {
    event.preventDefault();
    if (!canWrite || reason.trim().length < 4) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiPost(companyId, {
        action: "save-legal-profile",
        ...profile,
        registeredName: profile.registered_name,
        legalForm: profile.legal_form,
        jurisdictionCode: profile.jurisdiction_code,
        incorporationStatus: profile.incorporation_status,
        registrationReference: profile.registration_reference,
        incorporatedOn: profile.incorporated_on,
        registeredOffice: profile.registered_office,
        incorporationDocumentId: profile.incorporation_document_id,
        uraRegistrationStatus: profile.ura_registration_status,
        uraReferenceHint: profile.ura_reference_hint,
        uraDocumentId: profile.ura_document_id,
        pdpoRegistrationStatus: profile.pdpo_registration_status,
        pdpoReferenceHint: profile.pdpo_reference_hint,
        pdpoDocumentId: profile.pdpo_document_id,
        reason,
      });
      setNotice("Legal profile saved. Registration states remain evidence-gated.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "legal_profile_save_failed");
    } finally { setBusy(false); }
  }

  async function registerDocument(event: FormEvent) {
    event.preventDefault();
    if (!canWrite || reason.trim().length < 4) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiPost(companyId, {
        action: "register-governance-document",
        storedFileId,
        documentType,
        title: documentTitle,
        issuingAuthority: documentIssuer,
        referenceHint,
        issuedOn,
        expiresOn,
        reason,
      });
      setStoredFileId(""); setDocumentTitle(""); setDocumentIssuer(""); setReferenceHint(""); setIssuedOn(""); setExpiresOn("");
      setNotice("Private document metadata registered. It is not verified yet.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "document_register_failed");
    } finally { setBusy(false); }
  }

  async function verifyDocument(document: GovernanceDocument, decision: "VERIFIED" | "REJECTED") {
    if (!canVerify || reason.trim().length < 4) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiPost(companyId, {
        action: "verify-governance-document",
        documentId: document.id,
        decision,
        reason,
      });
      setNotice(decision === "VERIFIED" ? "Document verified by an independent reviewer." : "Document rejected; registration evidence cannot use it.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "document_verification_failed");
    } finally { setBusy(false); }
  }

  async function createObligation(event: FormEvent) {
    event.preventDefault();
    if (!canWrite || reason.trim().length < 4) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiPost(companyId, {
        action: "create-compliance-obligation",
        obligationCode,
        title: obligationTitle,
        authority: obligationAuthority,
        category: obligationCategory,
        applicabilityStatus: "UNVERIFIED",
        dueOn: obligationDueOn || null,
        recurrence: obligationRecurrence,
        officialSourceUrl: obligationSourceUrl,
        notes: obligationNotes,
        reason,
      });
      setNotice("Compliance obligation added for applicability review. It has not been assumed to apply.");
      setSelectedTemplate(""); setObligationCode(""); setObligationTitle(""); setObligationAuthority(""); setObligationDueOn(""); setObligationNotes(""); setObligationSourceUrl("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "obligation_create_failed");
    } finally { setBusy(false); }
  }

  async function updateObligation(
    obligation: Obligation,
    patch: Record<string, unknown>,
    message: string,
  ) {
    if (reason.trim().length < 4) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiPost(companyId, {
        action: "update-compliance-obligation",
        obligationId: obligation.id,
        ...patch,
        reason,
      });
      setNotice(message);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "obligation_update_failed");
    } finally { setBusy(false); }
  }

  return (
    <div className="governance-stack">
      <div className="grid-4">
        <div className="stat"><div className="stat-label">Incorporation</div><div className="stat-value status-value">{summary?.legalProfile.incorporation_status ?? "—"}</div><div className="stat-foot">Evidence-backed status</div></div>
        <div className="stat"><div className="stat-label">URA registration</div><div className="stat-value status-value">{summary?.legalProfile.ura_registration_status ?? "—"}</div><div className="stat-foot">Tax identity</div></div>
        <div className="stat"><div className="stat-label">PDPO registration</div><div className="stat-value status-value">{summary?.legalProfile.pdpo_registration_status ?? "—"}</div><div className="stat-foot">Data protection</div></div>
        <div className="stat"><div className="stat-label">Overdue obligations</div><div className="stat-value">{summary?.obligations.overdue ?? "—"}</div><div className="stat-foot">{summary?.obligations.dueNext30Days ?? 0} due in 30 days</div></div>
      </div>

      {error ? <div className="message error" role="alert">{error}</div> : null}
      {notice ? <div className="message success" role="status">{notice}</div> : null}

      <section className="panel">
        <div className="panel-head">
          <div><h2>Legal identity and registrations</h2><p>These fields are evidence-controlled. Never mark a registration as complete without an independently verified certificate.</p></div>
          <Building2 size={18} />
        </div>
        <form className="form-grid" onSubmit={saveLegalProfile}>
          <div className="field"><label htmlFor="registeredName">Registered legal name</label><input className="input" id="registeredName" value={profile.registered_name ?? ""} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, registered_name: e.target.value }))} maxLength={160} /></div>
          <div className="field"><label htmlFor="legalForm">Legal form</label><select className="input" id="legalForm" value={profile.legal_form} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, legal_form: e.target.value }))}>{LEGAL_FORMS.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <div className="field"><label htmlFor="incorporationStatus">Incorporation status</label><select className="input" id="incorporationStatus" value={profile.incorporation_status} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, incorporation_status: e.target.value }))}>{REGISTRATION_STATUSES.map(value => <option key={value}>{value}</option>)}</select></div>
          <div className="field"><label htmlFor="registrationReference">Registration reference</label><input className="input" id="registrationReference" value={profile.registration_reference ?? ""} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, registration_reference: e.target.value }))} maxLength={80} /></div>
          <div className="field"><label htmlFor="incorporatedOn">Incorporated on</label><input className="input" id="incorporatedOn" type="date" value={profile.incorporated_on ?? ""} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, incorporated_on: e.target.value }))} /></div>
          <div className="field"><label htmlFor="registeredOffice">Registered office</label><input className="input" id="registeredOffice" value={profile.registered_office ?? ""} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, registered_office: e.target.value }))} maxLength={240} /></div>
          <div className="field"><label htmlFor="uraStatus">URA registration status</label><select className="input" id="uraStatus" value={profile.ura_registration_status} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, ura_registration_status: e.target.value }))}>{REGISTRATION_STATUSES.map(value => <option key={value}>{value}</option>)}</select></div>
          <div className="field"><label htmlFor="uraHint">URA reference hint (last four only)</label><input className="input" id="uraHint" value={profile.ura_reference_hint ?? ""} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, ura_reference_hint: e.target.value.slice(-4) }))} maxLength={4} /></div>
          <div className="field"><label htmlFor="pdpoStatus">PDPO registration status</label><select className="input" id="pdpoStatus" value={profile.pdpo_registration_status} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, pdpo_registration_status: e.target.value }))}>{REGISTRATION_STATUSES.map(value => <option key={value}>{value}</option>)}</select></div>
          <div className="field"><label htmlFor="pdpoHint">PDPO reference hint (last four only)</label><input className="input" id="pdpoHint" value={profile.pdpo_reference_hint ?? ""} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, pdpo_reference_hint: e.target.value.slice(-4) }))} maxLength={4} /></div>
          {verifiedDocuments.length ? (
            <>
              <div className="field"><label htmlFor="incorpDoc">Verified incorporation evidence</label><select className="input" id="incorpDoc" value={profile.incorporation_document_id ?? ""} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, incorporation_document_id: e.target.value }))}><option value="">Choose verified document</option>{verifiedDocuments.filter(d => d.document_type === "CERTIFICATE_OF_INCORPORATION").map(d => <option key={d.id} value={d.id}>{d.title}</option>)}</select></div>
              <div className="field"><label htmlFor="uraDoc">Verified URA evidence</label><select className="input" id="uraDoc" value={profile.ura_document_id ?? ""} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, ura_document_id: e.target.value }))}><option value="">Choose verified document</option>{verifiedDocuments.filter(d => d.document_type === "URA_TIN_CERTIFICATE").map(d => <option key={d.id} value={d.id}>{d.title}</option>)}</select></div>
              <div className="field"><label htmlFor="pdpoDoc">Verified PDPO evidence</label><select className="input" id="pdpoDoc" value={profile.pdpo_document_id ?? ""} disabled={!canWrite} onChange={e => setProfile(p => ({ ...p, pdpo_document_id: e.target.value }))}><option value="">Choose verified document</option>{verifiedDocuments.filter(d => d.document_type === "PDPO_REGISTRATION_CERTIFICATE").map(d => <option key={d.id} value={d.id}>{d.title}</option>)}</select></div>
            </>
          ) : <div className="field full-width"><p className="form-hint">No independently verified certificates are registered yet. Registration statuses can remain UNVERIFIED or PENDING until evidence is uploaded to private company storage and reviewed by a different authorised person.</p></div>}
          <div className="field full-width"><label htmlFor="governanceReason">Reason for this change</label><input className="input" id="governanceReason" value={reason} onChange={e => setReason(e.target.value)} minLength={4} maxLength={300} required /></div>
          {canWrite ? <div className="form-action"><button className="button primary" type="submit" disabled={busy}><ShieldCheck size={14} /> Save legal profile</button></div> : null}
        </form>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div><h2>Compliance obligations</h2><p>Applicability defaults to UNVERIFIED. Confirm each item with URA, PDPO, NSSF or a qualified adviser before treating it as an obligation.</p></div>
          <ClipboardCheck size={18} />
        </div>
        {canWrite ? (
          <form className="form-grid" onSubmit={createObligation}>
            <div className="field full-width"><label htmlFor="obligationTemplate">Start from a suggested template</label><select className="input" id="obligationTemplate" value={selectedTemplate} onChange={e => applyTemplate(e.target.value)}><option value="">Choose a template or enter a new obligation below</option>{templates.map(item => <option key={item.code} value={item.code} disabled={existingCodes.has(item.code)}>{item.title}{existingCodes.has(item.code) ? " (already added)" : ""}</option>)}</select></div>
            <div className="field"><label htmlFor="obligationCode">Obligation code</label><input className="input" id="obligationCode" value={obligationCode} onChange={e => setObligationCode(e.target.value.toUpperCase())} maxLength={80} required /></div>
            <div className="field"><label htmlFor="obligationTitle">Obligation title</label><input className="input" id="obligationTitle" value={obligationTitle} onChange={e => setObligationTitle(e.target.value)} maxLength={180} required /></div>
            <div className="field"><label htmlFor="obligationAuthority">Authority</label><input className="input" id="obligationAuthority" value={obligationAuthority} onChange={e => setObligationAuthority(e.target.value)} maxLength={120} required /></div>
            <div className="field"><label htmlFor="obligationCategory">Category</label><select className="input" id="obligationCategory" value={obligationCategory} onChange={e => setObligationCategory(e.target.value)}>{["CORPORATE","TAX","DATA_PROTECTION","EMPLOYMENT","LICENSING","FINANCIAL","OTHER"].map(value => <option key={value}>{value}</option>)}</select></div>
            <div className="field"><label htmlFor="obligationDueOn">Due date (optional)</label><input className="input" id="obligationDueOn" type="date" value={obligationDueOn} onChange={e => setObligationDueOn(e.target.value)} /></div>
            <div className="field"><label htmlFor="obligationRecurrence">Recurrence</label><select className="input" id="obligationRecurrence" value={obligationRecurrence} onChange={e => setObligationRecurrence(e.target.value)}>{["ONCE","MONTHLY","QUARTERLY","ANNUAL","OTHER"].map(value => <option key={value}>{value}</option>)}</select></div>
            <div className="field full-width"><label htmlFor="obligationSourceUrl">Official source URL (HTTPS only)</label><input className="input" id="obligationSourceUrl" value={obligationSourceUrl} onChange={e => setObligationSourceUrl(e.target.value)} maxLength={500} /></div>
            <div className="field full-width"><label htmlFor="obligationNotes">Applicability / research note</label><textarea className="input" id="obligationNotes" value={obligationNotes} onChange={e => setObligationNotes(e.target.value)} maxLength={1000} rows={3} /></div>
            <div className="form-action"><button className="button primary" type="submit" disabled={busy || existingCodes.has(obligationCode)}><Plus size={14} /> Add for review</button></div>
          </form>
        ) : null}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Obligation</th><th>Authority</th><th>Applicability</th><th>Progress</th><th>Due date</th><th>Evidence / action</th></tr></thead>
            <tbody>
              {obligations.map(item => (
                <tr key={item.id}>
                  <td><strong>{item.title}</strong><br /><small>{item.obligation_code} · {item.category}</small></td>
                  <td>{item.authority}</td>
                  <td><span className={badge(item.applicability_status)}>{item.applicability_status}</span></td>
                  <td><span className={badge(item.is_overdue ? "OVERDUE" : item.workflow_status)}>{item.is_overdue ? "OVERDUE" : item.workflow_status}</span></td>
                  <td>{dateLabel(item.due_on)}</td>
                  <td>
                    {item.evidence_document_id ? <small>Evidence linked</small> : <small>Evidence required to file</small>}
                    {canFile && verifiedDocuments.length ? (
                      <div className="action-row">
                        <select
                          className="input"
                          aria-label={"Verified evidence for " + item.obligation_code}
                          value={evidenceSelections[item.id] ?? item.evidence_document_id ?? ""}
                          onChange={event => setEvidenceSelections(previous => ({ ...previous, [item.id]: event.target.value }))}
                        >
                          <option value="">Choose verified evidence</option>
                          {verifiedDocuments.map(document => <option key={document.id} value={document.id}>{document.document_type} · {document.title}</option>)}
                        </select>
                        <button
                          className="button small"
                          disabled={busy || !evidenceSelections[item.id] || evidenceSelections[item.id] === item.evidence_document_id}
                          onClick={() => void updateObligation(item,{evidenceDocumentId:evidenceSelections[item.id]},"Verified evidence linked to the obligation.")}
                        >Attach</button>
                      </div>
                    ) : null}
                    <div className="action-row">
                      {item.workflow_status === "OPEN" || item.workflow_status === "FAILED" ? <button className="button small" disabled={busy || !canFile} onClick={() => void updateObligation(item,{workflowStatus:"IN_PROGRESS"},"Obligation moved to in progress.")}>Start</button> : null}
                      {canWrite && item.applicability_status === "UNVERIFIED" ? <>
                        <button className="button small" disabled={busy} onClick={() => void updateObligation(item,{applicabilityStatus:"APPLICABLE"},"Applicability confirmed; check the due date and filing steps.")}>Applicable</button>
                        <button className="button small" disabled={busy} onClick={() => void updateObligation(item,{applicabilityStatus:"NOT_APPLICABLE"},"Marked not applicable with an audit reason.")}>N/A</button>
                      </> : null}
                      {canFile && item.workflow_status !== "FILED" && item.applicability_status === "APPLICABLE" && item.evidence_document_id ? <button className="button small primary" disabled={busy} onClick={() => void updateObligation(item,{workflowStatus:"FILED"},"Filing marked complete with verified evidence.")}>Mark filed</button> : null}
                    </div>
                  </td>
                </tr>
              ))}
              {!obligations.length ? <tr><td colSpan={6}><div className="empty">No compliance obligations have been registered. Use the templates above as a starting point.</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div><h2>Governance document register</h2><p>Only existing private company files can be linked. Public objects and files from another company are rejected by the database.</p></div>
          <FileText size={18} />
        </div>
        {canWrite ? (
          <form className="form-grid" onSubmit={registerDocument}>
            <div className="field"><label htmlFor="storedFileId">Existing private file ID</label><input className="input" id="storedFileId" value={storedFileId} onChange={e => setStoredFileId(e.target.value)} maxLength={80} required /></div>
            <div className="field"><label htmlFor="documentType">Document type</label><select className="input" id="documentType" value={documentType} onChange={e => setDocumentType(e.target.value)}>{DOCUMENT_TYPES.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div className="field"><label htmlFor="documentTitle">Document title</label><input className="input" id="documentTitle" value={documentTitle} onChange={e => setDocumentTitle(e.target.value)} maxLength={160} required /></div>
            <div className="field"><label htmlFor="documentIssuer">Issuing authority</label><input className="input" id="documentIssuer" value={documentIssuer} onChange={e => setDocumentIssuer(e.target.value)} maxLength={120} /></div>
            <div className="field"><label htmlFor="referenceHint">Reference hint (last four only)</label><input className="input" id="referenceHint" value={referenceHint} onChange={e => setReferenceHint(e.target.value.slice(-4))} maxLength={4} /></div>
            <div className="field"><label htmlFor="documentIssued">Issued on</label><input className="input" id="documentIssued" type="date" value={issuedOn} onChange={e => setIssuedOn(e.target.value)} /></div>
            <div className="field"><label htmlFor="documentExpires">Expires on</label><input className="input" id="documentExpires" type="date" value={expiresOn} onChange={e => setExpiresOn(e.target.value)} /></div>
            <div className="form-action"><button className="button primary" type="submit" disabled={busy}><Plus size={14} /> Register private file</button></div>
            <p className="form-hint full-width">File upload is not enabled on this screen. Upload the document to approved private Opoint company storage first, then link its stored file ID here. Do not paste the document contents or a public link.</p>
          </form>
        ) : null}
        <div className="table-wrap">
          <table><thead><tr><th>Document</th><th>Type</th><th>Reference</th><th>Status</th><th>Reviewer</th><th>Actions</th></tr></thead>
            <tbody>
              {documents.map(item => (
                <tr key={item.id}>
                  <td><strong>{item.title}</strong><br /><small>{item.issuing_authority ?? "No issuer"} · {dateLabel(item.issued_on)}</small></td>
                  <td>{item.document_type}</td>
                  <td>{item.reference_hint ? "••••" + item.reference_hint : "—"}</td>
                  <td><span className={badge(item.verification_status)}>{item.verification_status}</span></td>
                  <td>{item.verified_by ? "Reviewed" : "Not reviewed"}</td>
                  <td>{canVerify && item.verification_status === "UNVERIFIED" ? (
                    item.uploaded_by === userId ? <small>Independent review required; you uploaded this file.</small> :
                    <div className="action-row">
                      <button className="button small primary" disabled={busy} onClick={() => void verifyDocument(item,"VERIFIED")}><FileCheck2 size={12} /> Verify</button>
                      <button className="button small danger" disabled={busy} onClick={() => void verifyDocument(item,"REJECTED")}>Reject</button>
                    </div>
                  ) : "—"}</td>
                </tr>
              ))}
              {!documents.length ? <tr><td colSpan={6}><div className="empty">No governance evidence files have been linked yet.</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head"><div><h2>Evidence and audit safeguards</h2><p>All registration and filing states must be supported by a company-scoped, verified evidence record.</p></div><ShieldCheck size={18} /></div>
        <div className="grid-4">
          <div className="stat"><div className="stat-label">Documents</div><div className="stat-value">{summary?.documents.total ?? 0}</div><div className="stat-foot">{summary?.documents.verified ?? 0} verified · {summary?.documents.unverified ?? 0} awaiting review</div></div>
          <div className="stat"><div className="stat-label">Obligations</div><div className="stat-value">{summary?.obligations.total ?? 0}</div><div className="stat-foot">{summary?.obligations.applicabilityUnverified ?? 0} need applicability review</div></div>
          <div className="stat"><div className="stat-label">Workforce profiles</div><div className="stat-value">{summary?.workforce.employeeProfiles ?? 0}</div><div className="stat-foot">Employment records, separate from memberships</div></div>
          <div className="stat"><div className="stat-label">Access</div><div className="stat-value">Scoped</div><div className="stat-foot">OID identity · Opoint membership</div></div>
        </div>
      </section>
      <div className="toolbar"><button className="button" onClick={() => void load()} disabled={loading || busy}><RefreshCw size={13} /> Refresh governance data</button></div>
      {loading ? <div className="empty"><span className="spinner" /> Loading company governance…</div> : null}
    </div>
  );
}
