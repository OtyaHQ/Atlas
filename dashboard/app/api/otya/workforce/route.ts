import { cookies } from "next/headers";
import {
  callOpoint,
  fetchOtyaMe,
  isSameOriginRequest,
  jsonResponse,
  loadBrowserSession,
  readJsonLimited,
} from "@/lib/otya";

export const dynamic = "force-dynamic";

function clean(value: unknown, max = 160): string {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max)
    : "";
}

function idIsSafe(value: string): boolean {
  return /^[A-Za-z0-9._:-]{1,80}$/.test(value);
}

async function authenticatedContext() {
  const jar = await cookies();
  const session = await loadBrowserSession(jar);
  if (session.kind !== "authenticated") return { error: session.kind === "unavailable" ? "identity_service_unavailable" : "authentication_required", status: session.kind === "unavailable" ? 503 : 401 } as const;

  try {
    const me = await fetchOtyaMe(session.session.accessToken);
    return { session: session.session, memberships: me.memberships } as const;
  } catch {
    return { error: "opoint_membership_service_unavailable", status: 503 } as const;
  }
}

function requireCompany(memberships: Awaited<ReturnType<typeof fetchOtyaMe>>["memberships"], companyId: string) {
  return memberships.find(membership => membership.company_id === companyId && membership.status === "ACTIVE") ?? null;
}

async function forwardGet(request: Request): Promise<Response> {
  const context = await authenticatedContext();
  if ("error" in context) return jsonResponse({ error: context.error }, context.status);

  const url = new URL(request.url);
  const view = clean(url.searchParams.get("view"), 32);
  const companyId = clean(url.searchParams.get("companyId"), 80);
  const branchId = clean(url.searchParams.get("branchId"), 80);

  const routes: Record<string, string> = {
    staff: "/v1/staff",
    branches: "/v1/branches",
    invitations: "/v1/staff/invitations",
    assignments: "/v1/staff/work-assignments",
    "my-assignments": "/v1/me/work-assignments",
    "pending-memberships": "/v1/me/pending-memberships",
    "provider-operators": "/v1/me/provider-operator-assignments",
    "governance-summary": "/v1/governance/summary",
    "legal-profile": "/v1/governance/legal-profile",
    "governance-documents": "/v1/governance/documents",
    "compliance-templates": "/v1/governance/obligation-templates",
    "compliance-obligations": "/v1/governance/obligations",
    "obligation-events": "/v1/governance/obligations",
    "hr-summary": "/v1/hr/summary",
    "hr-reference-data": "/v1/hr/reference-data",
    "hr-employees": "/v1/hr/employees",
    "hr-employee-assignments": "/v1/hr/employees",
    "hr-employee-documents": "/v1/hr/employees",
    "finance-overview": "/v1/finance/overview",
    "finance-records": "/v1/finance/records",
  };
  const path = routes[view];
  if (!path) return jsonResponse({ error: "unsupported_workforce_view" }, 400);

  const headers = new Headers();
  if (companyId) {
    if (!requireCompany(context.memberships, companyId)) {
      return jsonResponse({ error: "company_access_denied" }, 403);
    }
    headers.set("X-Company-ID", companyId);
  } else if ([
    "staff", "branches", "invitations", "assignments",
    "governance-summary", "legal-profile", "governance-documents", "compliance-templates",
    "compliance-obligations", "obligation-events",
    "hr-summary", "hr-reference-data", "hr-employees", "hr-employee-assignments", "hr-employee-documents",
    "finance-overview", "finance-records",
  ].includes(view)) {
    return jsonResponse({ error: "company_selection_required" }, 400);
  }

  const target = new URL(path, "https://opoint.internal");
  if (view === "obligation-events") {
    const obligationId = clean(url.searchParams.get("obligationId"), 80);
    if (!idIsSafe(obligationId)) return jsonResponse({ error: "obligation_id_required" }, 400);
    target.pathname = "/v1/governance/obligations/" + encodeURIComponent(obligationId) + "/events";
  }
  if (view === "hr-employees") {
    const status = clean(url.searchParams.get("status"), 24).toUpperCase();
    if (status) target.searchParams.set("status", status);
  }
  if (view === "hr-employee-assignments" || view === "hr-employee-documents") {
    const employeeId = clean(url.searchParams.get("employeeId"), 80);
    if (!idIsSafe(employeeId)) return jsonResponse({ error: "employee_id_required" }, 400);
    const suffix = view === "hr-employee-assignments" ? "assignments" : "documents";
    target.pathname = "/v1/hr/employees/" + encodeURIComponent(employeeId) + "/" + suffix;
  }
  if (view === "finance-records") {
    const kind = clean(url.searchParams.get("kind"), 32).toLowerCase();
    if (!["expenses","purchases","reconciliations","journals","payments","cash-sessions","suppliers"].includes(kind)) {
      return jsonResponse({ error: "invalid_finance_record_type" }, 400);
    }
    target.searchParams.set("kind", kind);
  }
  if (branchId) {
    if (!idIsSafe(branchId)) return jsonResponse({ error: "invalid_branch" }, 400);
    if (view === "staff" || view === "branches" || view === "assignments" || view === "invitations") {
      target.searchParams.set("branchId", branchId);
    }
  }

  try {
    const upstream = await callOpoint(target.pathname + target.search, context.session.accessToken, {
      method: "GET",
      headers,
    });
    const body = await upstream.json().catch(() => ({}));
    return jsonResponse(body, upstream.status);
  } catch {
    return jsonResponse({ error: "opoint_api_unavailable" }, 503);
  }
}

async function forwardPost(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return jsonResponse({ error: "same_origin_required" }, 403);

  const context = await authenticatedContext();
  if ("error" in context) return jsonResponse({ error: context.error }, context.status);

  const parsed = await readJsonLimited(request, 8192);
  if ("error" in parsed) return jsonResponse({ error: parsed.error }, parsed.status);

  const body = parsed.value;
  const action = clean(body.action, 40);
  const companyId = clean(body.companyId, 80);
  const reason = clean(body.reason, 300);

  let path = "";
  let payload: Record<string, unknown> = {};
  let method = "POST";
  const headers = new Headers({ "Content-Type": "application/json" });

  if (action === "create-company") {
    if (!context.session.identity.emailVerified) {
      return jsonResponse({ error: "verified_account_email_required" }, 403);
    }
    const displayName = clean(body.displayName, 120);
    const legalName = clean(body.legalName, 180);
    const branchName = clean(body.branchName, 100) || "Main branch";
    const ownerName = clean(body.ownerName, 120);
    const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() ?? "";
    if (displayName.length < 2) return jsonResponse({ error: "company_name_required" }, 400);
    if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
      return jsonResponse({ error: "idempotency_key_required" }, 400);
    }
    path = "/v1/companies";
    headers.set("Idempotency-Key", idempotencyKey);
    payload = {
      displayName,
      ...(legalName ? { legalName } : {}),
      branchName,
      ...(ownerName ? { ownerName } : {}),
    };
  } else if (action === "accept-invitation") {
    const token = clean(body.token, 64).toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(token)) return jsonResponse({ error: "invalid_invitation_token" }, 400);
    if (!context.session.identity.emailVerified) return jsonResponse({ error: "verified_account_email_required" }, 403);
    path = "/v1/staff/invitations/accept";
    payload = { token };
  } else {
    if (!companyId || !requireCompany(context.memberships, companyId)) {
      return jsonResponse({ error: "company_access_denied" }, 403);
    }
    headers.set("X-Company-ID", companyId);

    switch (action) {
      case "create-invitation": {
        const email = clean(body.email, 254).toLowerCase();
        const displayName = clean(body.displayName, 120);
        const roleKey = clean(body.roleKey, 24).toUpperCase();
        const branchId = clean(body.branchId, 80);
        if (!email || !displayName || !roleKey) return jsonResponse({ error: "invitation_fields_required" }, 400);
        if (branchId && !idIsSafe(branchId)) return jsonResponse({ error: "invalid_branch" }, 400);
        path = "/v1/staff/invitations";
        payload = { email, displayName, roleKey, ...(branchId ? { branchId } : {}) };
        break;
      }
      case "revoke-invitation": {
        const invitationId = clean(body.invitationId, 80);
        if (!idIsSafe(invitationId) || reason.length < 4) return jsonResponse({ error: "invitation_id_and_reason_required" }, 400);
        path = "/v1/staff/invitations/" + encodeURIComponent(invitationId) + "/revoke";
        payload = { reason };
        break;
      }
      case "membership-status": {
        const membershipId = clean(body.membershipId, 80);
        const status = clean(body.status, 24).toUpperCase();
        if (!idIsSafe(membershipId) || !["ACTIVE", "SUSPENDED", "REVOKED"].includes(status) || reason.length < 4) {
          return jsonResponse({ error: "membership_id_status_and_reason_required" }, 400);
        }
        path = "/v1/staff/" + encodeURIComponent(membershipId) + "/status";
        payload = { status, reason };
        break;
      }
      case "create-assignment": {
        const staffMembershipId = clean(body.staffMembershipId, 80);
        const branchId = clean(body.branchId, 80);
        const workArea = clean(body.workArea, 24).toUpperCase();
        const dutyRole = clean(body.dutyRole, 24).toUpperCase();
        if (!idIsSafe(staffMembershipId) || !idIsSafe(branchId) || !["RETAIL", "MOBILE_MONEY"].includes(workArea)
          || !["OPERATOR", "SUPERVISOR", "APPROVER", "VIEWER"].includes(dutyRole) || reason.length < 4) {
          return jsonResponse({ error: "assignment_fields_invalid" }, 400);
        }
        const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() ?? "";
        if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
          return jsonResponse({ error: "idempotency_key_required" }, 400);
        }
        path = "/v1/staff/work-assignments";
        headers.set("Idempotency-Key", idempotencyKey);
        payload = { staffMembershipId, branchId, workArea, dutyRole, reason };
        break;
      }
      case "assignment-status": {
        const assignmentId = clean(body.assignmentId, 80);
        const status = clean(body.status, 24).toUpperCase();
        if (!idIsSafe(assignmentId) || !["ACTIVE", "SUSPENDED", "REVOKED"].includes(status) || reason.length < 4) {
          return jsonResponse({ error: "assignment_id_status_and_reason_required" }, 400);
        }
        path = "/v1/staff/work-assignments/" + encodeURIComponent(assignmentId) + "/status";
        payload = { status, reason };
        break;
      }
      case "save-legal-profile": {
        path = "/v1/governance/legal-profile";
        method = "PUT";
        payload = {
          registeredName: clean(body.registeredName, 160) || null,
          legalForm: clean(body.legalForm, 48).toUpperCase(),
          jurisdictionCode: clean(body.jurisdictionCode || "UG", 3).toUpperCase(),
          incorporationStatus: clean(body.incorporationStatus, 24).toUpperCase(),
          registrationReference: clean(body.registrationReference, 80) || null,
          incorporatedOn: body.incorporatedOn === "" ? null : body.incorporatedOn,
          registeredOffice: clean(body.registeredOffice, 240) || null,
          incorporationDocumentId: clean(body.incorporationDocumentId, 80) || null,
          uraRegistrationStatus: clean(body.uraRegistrationStatus, 24).toUpperCase(),
          uraReferenceHint: clean(body.uraReferenceHint, 80) || null,
          uraDocumentId: clean(body.uraDocumentId, 80) || null,
          pdpoRegistrationStatus: clean(body.pdpoRegistrationStatus, 24).toUpperCase(),
          pdpoReferenceHint: clean(body.pdpoReferenceHint, 80) || null,
          pdpoDocumentId: clean(body.pdpoDocumentId, 80) || null,
        };
        if (reason.length < 4) return jsonResponse({ error: "reason_required" }, 400);
        payload.reason = reason;
        break;
      }
      case "create-compliance-obligation": {
        const obligationCode = clean(body.obligationCode, 80).toUpperCase();
        const title = clean(body.title, 180);
        const authority = clean(body.authority, 120);
        const category = clean(body.category, 24).toUpperCase();
        const applicabilityStatus = clean(body.applicabilityStatus || "UNVERIFIED", 24).toUpperCase();
        if (!/^[A-Z0-9][A-Z0-9._:-]{2,79}$/.test(obligationCode) || title.length < 3 || authority.length < 2) {
          return jsonResponse({ error: "obligation_fields_required" }, 400);
        }
        if (reason.length < 4) return jsonResponse({ error: "reason_required" }, 400);
        path = "/v1/governance/obligations";
        payload = {
          obligationCode, title, authority, category, applicabilityStatus,
          jurisdictionCode: "UG",
          dueOn: body.dueOn || null,
          recurrence: clean(body.recurrence || "ONCE", 16).toUpperCase(),
          responsibleMembershipId: clean(body.responsibleMembershipId, 80) || null,
          officialSourceUrl: clean(body.officialSourceUrl, 500) || null,
          notes: clean(body.notes, 1000) || null,
          reason,
        };
        break;
      }
      case "update-compliance-obligation": {
        const obligationId = clean(body.obligationId, 80);
        if (!idIsSafe(obligationId) || reason.length < 4) {
          return jsonResponse({ error: "obligation_id_and_reason_required" }, 400);
        }
        path = "/v1/governance/obligations/" + encodeURIComponent(obligationId);
        method = "PATCH";
        payload = {
          ...(body.applicabilityStatus !== undefined ? { applicabilityStatus: clean(body.applicabilityStatus, 24).toUpperCase() } : {}),
          ...(body.workflowStatus !== undefined ? { workflowStatus: clean(body.workflowStatus, 24).toUpperCase() } : {}),
          ...(body.dueOn !== undefined ? { dueOn: body.dueOn || null } : {}),
          ...(body.recurrence !== undefined ? { recurrence: clean(body.recurrence, 16).toUpperCase() } : {}),
          ...(body.responsibleMembershipId !== undefined ? { responsibleMembershipId: clean(body.responsibleMembershipId, 80) || null } : {}),
          ...(body.evidenceDocumentId !== undefined ? { evidenceDocumentId: clean(body.evidenceDocumentId, 80) || null } : {}),
          ...(body.filingReference !== undefined ? { filingReference: clean(body.filingReference, 120) || null } : {}),
          ...(body.notes !== undefined ? { notes: clean(body.notes, 1000) || null } : {}),
          reason,
        };
        break;
      }
      case "register-governance-document": {
        const storedFileId = clean(body.storedFileId, 80);
        const documentType = clean(body.documentType, 48).toUpperCase();
        const title = clean(body.title, 160);
        if (!idIsSafe(storedFileId) || title.length < 2 || reason.length < 4) {
          return jsonResponse({ error: "private_file_title_and_reason_required" }, 400);
        }
        path = "/v1/governance/documents";
        payload = {
          storedFileId, documentType, title,
          issuingAuthority: clean(body.issuingAuthority, 120) || null,
          referenceHint: clean(body.referenceHint, 80) || null,
          issuedOn: body.issuedOn || null,
          expiresOn: body.expiresOn || null,
          reason,
        };
        break;
      }
      case "verify-governance-document": {
        const documentId = clean(body.documentId, 80);
        const decision = clean(body.decision, 16).toUpperCase();
        if (!idIsSafe(documentId) || !["VERIFIED", "REJECTED"].includes(decision) || reason.length < 4) {
          return jsonResponse({ error: "document_decision_and_reason_required" }, 400);
        }
        path = "/v1/governance/documents/" + encodeURIComponent(documentId) + "/verify";
        payload = { decision, reason };
        break;
      }

      case "create-employee": {
        const staffMembershipId = clean(body.staffMembershipId, 80);
        const employeeNumber = clean(body.employeeNumber, 32).toUpperCase();
        const employmentType = clean(body.employmentType || "PERMANENT", 24).toUpperCase();
        const hireDate = body.hireDate || null;
        const workPhone = clean(body.workPhone, 30) || null;
        const workEmail = clean(body.workEmail, 254).toLowerCase() || null;
        if (!idIsSafe(staffMembershipId) || !/^[A-Z0-9][A-Z0-9._-]{1,31}$/.test(employeeNumber) || reason.length < 4) {
          return jsonResponse({ error: "employee_profile_fields_invalid" }, 400);
        }
        path = "/v1/hr/employees";
        payload = { staffMembershipId, employeeNumber, employmentType, hireDate, workPhone, workEmail, notes: clean(body.notes, 1000) || null, reason };
        break;
      }
      case "update-employee": {
        const employeeId = clean(body.employeeId, 80);
        const employmentStatus = clean(body.employmentStatus, 24).toUpperCase();
        if (!idIsSafe(employeeId) || !employmentStatus || reason.length < 4) {
          return jsonResponse({ error: "employee_id_status_and_reason_required" }, 400);
        }
        path = "/v1/hr/employees/" + encodeURIComponent(employeeId);
        method = "PATCH";
        payload = {
          employmentStatus,
          ...(body.employmentType !== undefined ? { employmentType: clean(body.employmentType, 24).toUpperCase() } : {}),
          ...(body.hireDate !== undefined ? { hireDate: body.hireDate || null } : {}),
          ...(body.endDate !== undefined ? { endDate: body.endDate || null } : {}),
          ...(body.workPhone !== undefined ? { workPhone: clean(body.workPhone, 30) || null } : {}),
          ...(body.workEmail !== undefined ? { workEmail: clean(body.workEmail, 254).toLowerCase() || null } : {}),
          ...(body.notes !== undefined ? { notes: clean(body.notes, 1000) || null } : {}),
          reason,
        };
        break;
      }
      case "create-employee-assignment": {
        const employeeId = clean(body.employeeId, 80);
        const branchId = clean(body.branchId, 80);
        const departmentId = clean(body.departmentId, 80);
        const positionId = clean(body.positionId, 80);
        const assignmentType = clean(body.assignmentType || "PRIMARY", 16).toUpperCase();
        if (!idIsSafe(employeeId) || !idIsSafe(branchId)
          || (departmentId && !idIsSafe(departmentId)) || (positionId && !idIsSafe(positionId))
          || reason.length < 4) {
          return jsonResponse({ error: "employee_assignment_fields_invalid" }, 400);
        }
        path = "/v1/hr/employees/" + encodeURIComponent(employeeId) + "/assignments";
        payload = {
          branchId, departmentId: departmentId || null, positionId: positionId || null,
          assignmentType, startsAt: body.startsAt || null, endsAt: body.endsAt || null, reason,
        };
        break;
      }
      case "update-employee-assignment": {
        const assignmentId = clean(body.assignmentId, 80);
        const status = clean(body.status, 16).toUpperCase();
        if (!idIsSafe(assignmentId) || !status || reason.length < 4) {
          return jsonResponse({ error: "employee_assignment_id_status_and_reason_required" }, 400);
        }
        path = "/v1/hr/assignments/" + encodeURIComponent(assignmentId);
        method = "PATCH";
        payload = { status, reason };
        break;
      }
      case "register-employee-document": {
        const employeeId = clean(body.employeeId, 80);
        const storedFileId = clean(body.storedFileId, 80);
        const documentType = clean(body.documentType, 40).toUpperCase();
        if (!idIsSafe(employeeId) || !idIsSafe(storedFileId) || !documentType || reason.length < 4) {
          return jsonResponse({ error: "employee_document_fields_invalid" }, 400);
        }
        path = "/v1/hr/employees/" + encodeURIComponent(employeeId) + "/documents";
        payload = {
          storedFileId, documentType, classification: clean(body.classification || "CONFIDENTIAL", 16).toUpperCase(),
          issuedAt: body.issuedAt || null, expiresAt: body.expiresAt || null, reason,
        };
        break;
      }
      default:
        return jsonResponse({ error: "unsupported_workforce_action" }, 400);
    }
  }

  try {
    const scopedPath = companyId ? path + "?companyId=" + encodeURIComponent(companyId) : path;
    const upstream = await callOpoint(scopedPath, context.session.accessToken, {
      method,
      headers,
      body: JSON.stringify(payload),
    });
    const responseBody = await upstream.json().catch(() => ({}));
    return jsonResponse(responseBody, upstream.status);
  } catch {
    return jsonResponse({ error: "opoint_api_unavailable" }, 503);
  }
}

export async function GET(request: Request): Promise<Response> {
  return forwardGet(request);
}

export async function POST(request: Request): Promise<Response> {
  return forwardPost(request);
}
