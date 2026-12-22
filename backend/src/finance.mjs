const FINANCE_ROLES = new Set(["OWNER", "ADMIN", "ACCOUNTANT", "AUDITOR"]);
const FINANCE_RECORD_TYPES = new Set([
  "expenses", "purchases", "reconciliations", "journals", "payments",
  "cash-sessions", "suppliers",
]);

function json(body, status = 200, requestId) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      ...(requestId ? { "X-Request-Id": requestId } : {}),
    },
  });
}
function clean(value, max = 80) {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max)
    : "";
}
function safeId(value) {
  return typeof value === "string" && /^[A-Za-z0-9._:-]{1,80}$/.test(value);
}

export async function handleFinanceRoutes(request, env, identity, membership, url, requestId) {
  if (!url.pathname.startsWith("/v1/finance/")) return null;
  if (!env?.DB?.prepare) return json({ error: "database_unavailable", requestId }, 503, requestId);
  if (!FINANCE_ROLES.has(membership?.role_key)) {
    return json({ error: "finance_read_access_denied", requestId }, 403, requestId);
  }
  const companyId = membership.company_id;
  const requestedBranch = url.searchParams.get("branchId");
  const headerBranch = request.headers.get("x-branch-id");
  if ((requestedBranch !== null && !safeId(requestedBranch))
    || (headerBranch !== null && !safeId(headerBranch))) {
    return json({ error: "invalid_branch_id", requestId }, 400, requestId);
  }
  if (requestedBranch && headerBranch && requestedBranch !== headerBranch) {
    return json({ error: "branch_scope_conflict", requestId }, 400, requestId);
  }
  const selectedBranch = requestedBranch || headerBranch || null;
  const companyWide = ["OWNER", "ADMIN"].includes(membership.role_key);
  const assignedBranch = companyWide ? null : (membership.branch_id || null);
  if (assignedBranch && selectedBranch && assignedBranch !== selectedBranch) {
    return json({ error: "branch_access_denied", requestId }, 403, requestId);
  }
  const branchId = assignedBranch || selectedBranch;
  if (branchId) {
    if (!safeId(branchId)) return json({ error: "invalid_branch_id", requestId }, 400, requestId);
    const branch = await env.DB.prepare(
      "SELECT id FROM branches WHERE company_id=?1 AND id=?2 AND status='ACTIVE' LIMIT 1",
    ).bind(companyId, branchId).first();
    if (!branch) return json({ error: "active_company_branch_required", requestId }, 404, requestId);
  }

  if (request.method === "GET" && url.pathname === "/v1/finance/overview") {
    try {
      const queries = await Promise.all([
        env.DB.prepare(
          "SELECT COUNT(*) AS total,SUM(CASE WHEN status IN ('DRAFT','RECORDED') THEN 1 ELSE 0 END) AS awaitingApproval,SUM(CASE WHEN status='APPROVED' THEN 1 ELSE 0 END) AS approved,SUM(CASE WHEN status='VOIDED' THEN 1 ELSE 0 END) AS voided,COALESCE(SUM(CASE WHEN status='APPROVED' THEN amount ELSE 0 END),0) AS approvedAmountUGX,COALESCE(SUM(CASE WHEN status IN ('DRAFT','RECORDED') THEN amount ELSE 0 END),0) AS awaitingApprovalAmountUGX FROM business_expenses WHERE company_id=?1 AND (?2 IS NULL OR branch_id=?2)",
        ).bind(companyId, branchId).first(),
        env.DB.prepare(
          "SELECT COUNT(*) AS total,SUM(CASE WHEN status='DRAFT' THEN 1 ELSE 0 END) AS drafts,SUM(CASE WHEN status='APPROVED' THEN 1 ELSE 0 END) AS approved,SUM(CASE WHEN status='PARTIALLY_RECEIVED' THEN 1 ELSE 0 END) AS partiallyReceived,SUM(CASE WHEN status='RECEIVED' THEN 1 ELSE 0 END) AS received,COALESCE(SUM(CASE WHEN status IN ('APPROVED','PARTIALLY_RECEIVED','RECEIVED') THEN total_amount ELSE 0 END),0) AS committedAmountUGX FROM purchase_orders WHERE company_id=?1 AND (?2 IS NULL OR branch_id=?2)",
        ).bind(companyId, branchId).first(),
        env.DB.prepare(
          "SELECT COUNT(*) AS total,SUM(CASE WHEN status IN ('OPEN','SUBMITTED','REJECTED') THEN 1 ELSE 0 END) AS unresolved,SUM(CASE WHEN status='APPROVED' THEN 1 ELSE 0 END) AS approved,SUM(CASE WHEN status='REJECTED' THEN 1 ELSE 0 END) AS rejected,COALESCE(SUM(CASE WHEN status IN ('OPEN','SUBMITTED','REJECTED') THEN ABS(difference_amount) ELSE 0 END),0) AS unresolvedDifferenceUGX FROM reconciliation_sessions WHERE company_id=?1 AND (?2 IS NULL OR branch_id=?2)",
        ).bind(companyId, branchId).first(),
        env.DB.prepare(
          "SELECT COUNT(*) AS total,SUM(CASE WHEN e.status='POSTED' THEN 1 ELSE 0 END) AS posted,SUM(CASE WHEN e.status='DRAFT' THEN 1 ELSE 0 END) AS drafts,SUM(CASE WHEN e.status='REVERSED' THEN 1 ELSE 0 END) AS reversed,COALESCE(SUM(CASE WHEN e.status='POSTED' THEN b.debit_total ELSE 0 END),0) AS postedDebitsUGX,COALESCE(SUM(CASE WHEN e.status='POSTED' THEN b.credit_total ELSE 0 END),0) AS postedCreditsUGX,COALESCE(SUM(CASE WHEN e.status='POSTED' AND b.difference<>0 THEN 1 ELSE 0 END),0) AS unbalancedPosted FROM journal_entry_balances b JOIN journal_entries e ON e.company_id=b.company_id AND e.id=b.journal_entry_id WHERE e.company_id=?1 AND (?2 IS NULL OR e.branch_id=?2)",
        ).bind(companyId, branchId).first(),
        env.DB.prepare(
          "SELECT COUNT(*) AS total,SUM(CASE WHEN status='PENDING' THEN 1 ELSE 0 END) AS pending,SUM(CASE WHEN status='UNKNOWN' THEN 1 ELSE 0 END) AS unknown,SUM(CASE WHEN status='FAILED' THEN 1 ELSE 0 END) AS failed,SUM(CASE WHEN status='SUCCEEDED' THEN 1 ELSE 0 END) AS succeeded,COALESCE(SUM(CASE WHEN status='SUCCEEDED' THEN amount ELSE 0 END),0) AS succeededAmountUGX,COALESCE(SUM(CASE WHEN status IN ('PENDING','UNKNOWN') THEN amount ELSE 0 END),0) AS unresolvedAmountUGX FROM payment_intents WHERE company_id=?1 AND (?2 IS NULL OR branch_id=?2)",
        ).bind(companyId, branchId).first(),
        env.DB.prepare(
          "SELECT COUNT(*) AS total,SUM(CASE WHEN status='ACTIVE' THEN 1 ELSE 0 END) AS active,SUM(CASE WHEN status='SUSPENDED' THEN 1 ELSE 0 END) AS suspended,SUM(CASE WHEN status='CLOSED' THEN 1 ELSE 0 END) AS closed FROM cash_accounts WHERE company_id=?1 AND (?2 IS NULL OR branch_id=?2)",
        ).bind(companyId, branchId).first(),
        env.DB.prepare(
          "SELECT COUNT(*) AS total,SUM(CASE WHEN status IN ('OPEN','SUBMITTED','DISPUTED') THEN 1 ELSE 0 END) AS openOrDisputed,SUM(CASE WHEN status='CLOSED' THEN 1 ELSE 0 END) AS closed,COALESCE(SUM(CASE WHEN status IN ('SUBMITTED','DISPUTED') THEN ABS(COALESCE(difference_amount,0)) ELSE 0 END),0) AS pendingCashDifferenceUGX FROM cash_sessions WHERE company_id=?1 AND (?2 IS NULL OR branch_id=?2)",
        ).bind(companyId, branchId).first(),
        env.DB.prepare(
          "SELECT COUNT(*) AS total,SUM(CASE WHEN status='ACTIVE' THEN 1 ELSE 0 END) AS active,SUM(CASE WHEN status='BLOCKED' THEN 1 ELSE 0 END) AS blocked FROM suppliers WHERE company_id=?1",
        ).bind(companyId).first(),
        env.DB.prepare(
          "SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN c.status='EARNED' THEN c.amount ELSE 0 END),0) AS earnedUGX,COALESCE(SUM(CASE WHEN c.status='PENDING' THEN c.amount ELSE 0 END),0) AS pendingUGX,COALESCE(SUM(CASE WHEN c.status='REVERSED' THEN c.amount ELSE 0 END),0) AS reversedUGX FROM commission_entries c LEFT JOIN payment_intents pi ON pi.company_id=c.company_id AND pi.id=c.payment_intent_id LEFT JOIN agency_operations ao ON ao.company_id=c.company_id AND ao.id=c.agency_operation_id WHERE c.company_id=?1 AND (?2 IS NULL OR COALESCE(pi.branch_id,ao.branch_id)=?2)",
        ).bind(companyId, branchId).first(),
        env.DB.prepare(
          "SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN status='COMPLETED' THEN total_amount ELSE 0 END),0) AS completedSalesUGX FROM sales WHERE company_id=?1 AND (?2 IS NULL OR branch_id=?2)",
        ).bind(companyId, branchId).first(),
        env.DB.prepare(
          "SELECT COUNT(*) AS total FROM journal_entries WHERE company_id=?1 AND branch_id IS NULL",
        ).bind(companyId).first(),
      ]);
      const number = (row, key) => Number(row?.[key] ?? 0);
      const [expenses,purchases,reconciliations,journals,payments,cashAccounts,cashSessions,suppliers,commissions,sales,companyLevelJournals] = queries;
      return json({
        data: {
          currency: "UGX",
          branchId,
          expenses: {
            total:number(expenses,"total"),awaitingApproval:number(expenses,"awaitingApproval"),
            approved:number(expenses,"approved"),voided:number(expenses,"voided"),
            approvedAmountUGX:number(expenses,"approvedAmountUGX"),
            awaitingApprovalAmountUGX:number(expenses,"awaitingApprovalAmountUGX"),
          },
          purchases: {
            total:number(purchases,"total"),drafts:number(purchases,"drafts"),
            approved:number(purchases,"approved"),partiallyReceived:number(purchases,"partiallyReceived"),
            received:number(purchases,"received"),committedAmountUGX:number(purchases,"committedAmountUGX"),
          },
          reconciliations: {
            total:number(reconciliations,"total"),unresolved:number(reconciliations,"unresolved"),
            approved:number(reconciliations,"approved"),rejected:number(reconciliations,"rejected"),
            unresolvedDifferenceUGX:number(reconciliations,"unresolvedDifferenceUGX"),
          },
          journals: {
            scope: branchId ? "BRANCH" : "COMPANY",
            companyLevelEntriesExcluded: branchId ? number(companyLevelJournals,"total") : 0,
            total:number(journals,"total"),posted:number(journals,"posted"),drafts:number(journals,"drafts"),
            reversed:number(journals,"reversed"),postedDebitsUGX:number(journals,"postedDebitsUGX"),
            postedCreditsUGX:number(journals,"postedCreditsUGX"),unbalancedPosted:number(journals,"unbalancedPosted"),
          },
          payments: {
            total:number(payments,"total"),pending:number(payments,"pending"),unknown:number(payments,"unknown"),
            failed:number(payments,"failed"),succeeded:number(payments,"succeeded"),
            succeededAmountUGX:number(payments,"succeededAmountUGX"),unresolvedAmountUGX:number(payments,"unresolvedAmountUGX"),
          },
          cashAccounts: {
            total:number(cashAccounts,"total"),active:number(cashAccounts,"active"),
            suspended:number(cashAccounts,"suspended"),closed:number(cashAccounts,"closed"),
          },
          cashSessions: {
            total:number(cashSessions,"total"),openOrDisputed:number(cashSessions,"openOrDisputed"),
            closed:number(cashSessions,"closed"),pendingCashDifferenceUGX:number(cashSessions,"pendingCashDifferenceUGX"),
          },
          suppliers: {
            scope: "COMPANY",
            total:number(suppliers,"total"),active:number(suppliers,"active"),blocked:number(suppliers,"blocked"),
          },
          commissions: {
            scope: branchId ? "BRANCH" : "COMPANY",
            total:number(commissions,"total"),earnedUGX:number(commissions,"earnedUGX"),
            pendingUGX:number(commissions,"pendingUGX"),reversedUGX:number(commissions,"reversedUGX"),
          },
          sales: { total:number(sales,"total"),completedSalesUGX:number(sales,"completedSalesUGX") },
        },
        requestId,
      }, 200, requestId);
    } catch (error) {
      console.error("[opoint/finance] overview read failed", { type:error?.name||"Error" });
      return json({ error:"finance_overview_unavailable",requestId },503,requestId);
    }
  }

  if (request.method === "GET" && url.pathname === "/v1/finance/records") {
    const kind = clean(url.searchParams.get("kind"), 32).toLowerCase();
    if (!FINANCE_RECORD_TYPES.has(kind)) return json({ error:"invalid_finance_record_type",requestId },400,requestId);
    try {
      let rows;
      if (kind === "expenses") {
        rows = await env.DB.prepare(
          "SELECT e.id,e.branch_id,b.name AS branch_name,e.expense_reference,e.category_code,e.description,e.amount,e.currency,e.status,e.recorded_by,e.approved_by,e.created_at FROM business_expenses e JOIN branches b ON b.company_id=e.company_id AND b.id=e.branch_id WHERE e.company_id=?1 AND (?2 IS NULL OR e.branch_id=?2) ORDER BY e.created_at DESC LIMIT 100",
        ).bind(companyId,branchId).all();
      } else if (kind === "purchases") {
        rows = await env.DB.prepare(
          "SELECT p.id,p.branch_id,b.name AS branch_name,p.order_number,p.status,p.currency,p.subtotal_amount,p.tax_amount,p.total_amount,p.created_by,p.approved_by,p.created_at,s.display_name AS supplier_name FROM purchase_orders p JOIN branches b ON b.company_id=p.company_id AND b.id=p.branch_id JOIN suppliers s ON s.company_id=p.company_id AND s.id=p.supplier_id WHERE p.company_id=?1 AND (?2 IS NULL OR p.branch_id=?2) ORDER BY p.created_at DESC LIMIT 100",
        ).bind(companyId,branchId).all();
      } else if (kind === "reconciliations") {
        rows = await env.DB.prepare(
          "SELECT r.id,r.branch_id,b.name AS branch_name,r.reconciliation_type,r.provider_code,r.business_date,r.expected_amount,r.counted_amount,r.difference_amount,r.status,r.prepared_by,r.approved_by,r.created_at,r.updated_at,(SELECT COUNT(*) FROM reconciliation_items i WHERE i.company_id=r.company_id AND i.reconciliation_session_id=r.id) AS item_count FROM reconciliation_sessions r JOIN branches b ON b.company_id=r.company_id AND b.id=r.branch_id WHERE r.company_id=?1 AND (?2 IS NULL OR r.branch_id=?2) ORDER BY r.business_date DESC,r.created_at DESC LIMIT 100",
        ).bind(companyId,branchId).all();
      } else if (kind === "journals") {
        rows = await env.DB.prepare(
          "SELECT e.id,e.branch_id,e.entry_number,e.source_type,e.source_id,e.status,e.currency,e.description,e.created_by,e.posted_by,e.created_at,e.posted_at,b.debit_total,b.credit_total,b.difference,b.line_count FROM journal_entries e JOIN journal_entry_balances b ON b.company_id=e.company_id AND b.journal_entry_id=e.id WHERE e.company_id=?1 AND (?2 IS NULL OR e.branch_id=?2) ORDER BY e.created_at DESC LIMIT 100",
        ).bind(companyId,branchId).all();
      } else if (kind === "payments") {
        rows = await env.DB.prepare(
          "SELECT id,branch_id,source_type,operation_type,provider_code,status,amount,fee_amount,commission_amount,currency,CASE WHEN provider_reference IS NOT NULL AND trim(provider_reference)<>'' THEN 1 ELSE 0 END AS has_provider_reference,CASE WHEN external_reference IS NOT NULL AND trim(external_reference)<>'' THEN 1 ELSE 0 END AS has_external_reference,failure_code,created_at,updated_at,resolved_at FROM payment_intents WHERE company_id=?1 AND (?2 IS NULL OR branch_id=?2) ORDER BY created_at DESC LIMIT 100",
        ).bind(companyId,branchId).all();
      } else if (kind === "cash-sessions") {
        rows = await env.DB.prepare(
          "SELECT cs.id,cs.branch_id,b.name AS branch_name,cs.cash_account_id,ca.display_name AS cash_account_name,ca.work_area,cs.opening_amount,cs.expected_closing_amount,cs.counted_closing_amount,cs.difference_amount,cs.status,cs.opened_at,cs.closed_at FROM cash_sessions cs JOIN branches b ON b.company_id=cs.company_id AND b.id=cs.branch_id JOIN cash_accounts ca ON ca.company_id=cs.company_id AND ca.id=cs.cash_account_id WHERE cs.company_id=?1 AND (?2 IS NULL OR cs.branch_id=?2) ORDER BY cs.opened_at DESC LIMIT 100",
        ).bind(companyId,branchId).all();
      } else {
        rows = await env.DB.prepare(
          "SELECT id,supplier_ref,display_name,status,created_at,updated_at FROM suppliers WHERE company_id=?1 ORDER BY display_name LIMIT 100",
        ).bind(companyId).all();
      }
      let scope = { level: branchId ? "BRANCH" : "COMPANY", branchId, branchFilterApplied: Boolean(branchId) };
      if (kind === "suppliers") {
        scope = { level: "COMPANY", branchId: null, branchFilterApplied: false };
      } else if (kind === "journals" && branchId) {
        const unassigned = await env.DB.prepare(
          "SELECT COUNT(*) AS total FROM journal_entries WHERE company_id=?1 AND branch_id IS NULL",
        ).bind(companyId).first();
        scope.companyLevelEntriesExcluded = Number(unassigned?.total ?? 0);
      }
      return json({ data:rows.results??[],scope,requestId },200,requestId);
    } catch (error) {
      console.error("[opoint/finance] records read failed",{type:error?.name||"Error",kind});
      return json({ error:"finance_records_unavailable",requestId },503,requestId);
    }
  }

  return json({ error:"finance_route_not_found",requestId },404,requestId);
}
