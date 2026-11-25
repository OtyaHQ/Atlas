-- Opoint company governance and statutory-compliance evidence register.
-- This is an operational register only. It does not assert legal incorporation,
-- tax registration, PDPO registration or completion of any filing.
-- Evidence links to Opoint's existing private stored_files/R2 path.

CREATE TABLE IF NOT EXISTS governance_documents (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  stored_file_id TEXT NOT NULL REFERENCES stored_files(id) ON DELETE RESTRICT,
  document_type TEXT NOT NULL CHECK (document_type IN (
    'CERTIFICATE_OF_INCORPORATION','MEMORANDUM_AND_ARTICLES','BUSINESS_REGISTRATION',
    'BENEFICIAL_OWNERSHIP_REGISTER','SHARE_REGISTER','DIRECTOR_REGISTER',
    'URA_TIN_CERTIFICATE','TAX_RETURN','PDPO_REGISTRATION_CERTIFICATE',
    'PDPO_ANNUAL_COMPLIANCE_REPORT','NSSF_EMPLOYER_CERTIFICATE',
    'TRADING_LICENSE','BOARD_RESOLUTION','EMPLOYMENT_POLICY','STAFF_HANDBOOK',
    'CONTRACT','INSURANCE_CERTIFICATE','OTHER'
  )),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 160),
  issuing_authority TEXT,
  reference_hint TEXT,
  issued_on TEXT,
  expires_on TEXT,
  verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED'
    CHECK (verification_status IN ('UNVERIFIED','VERIFIED','REJECTED')),
  uploaded_by TEXT NOT NULL,
  verified_by TEXT,
  verified_at TEXT,
  verification_reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(company_id,id),
  UNIQUE(company_id,stored_file_id),
  CHECK (
    (verification_status='UNVERIFIED' AND verified_by IS NULL AND verified_at IS NULL)
    OR (verification_status IN ('VERIFIED','REJECTED') AND verified_by IS NOT NULL AND verified_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_governance_documents_company_type
  ON governance_documents(company_id,document_type,verification_status,created_at DESC);

CREATE TABLE IF NOT EXISTS company_legal_profiles (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL UNIQUE REFERENCES companies(id) ON DELETE RESTRICT,
  registered_name TEXT,
  legal_form TEXT NOT NULL DEFAULT 'UNKNOWN'
    CHECK (legal_form IN ('UNKNOWN','COMPANY_LIMITED_BY_SHARES','COMPANY_LIMITED_BY_GUARANTEE',
      'SOLE_PROPRIETORSHIP','PARTNERSHIP','NGO','OTHER')),
  jurisdiction_code TEXT NOT NULL DEFAULT 'UG',
  incorporation_status TEXT NOT NULL DEFAULT 'UNVERIFIED'
    CHECK (incorporation_status IN ('UNVERIFIED','PENDING','REGISTERED','NOT_REGISTERED','NOT_APPLICABLE')),
  registration_reference TEXT,
  incorporated_on TEXT,
  registered_office TEXT,
  incorporation_document_id TEXT REFERENCES governance_documents(id),
  ura_registration_status TEXT NOT NULL DEFAULT 'UNVERIFIED'
    CHECK (ura_registration_status IN ('UNVERIFIED','PENDING','REGISTERED','NOT_REGISTERED','NOT_APPLICABLE')),
  ura_reference_hint TEXT,
  ura_document_id TEXT REFERENCES governance_documents(id),
  pdpo_registration_status TEXT NOT NULL DEFAULT 'UNVERIFIED'
    CHECK (pdpo_registration_status IN ('UNVERIFIED','PENDING','REGISTERED','NOT_REGISTERED','NOT_APPLICABLE')),
  pdpo_reference_hint TEXT,
  pdpo_document_id TEXT REFERENCES governance_documents(id),
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (incorporation_status <> 'REGISTERED' OR
    (registered_name IS NOT NULL AND incorporated_on IS NOT NULL AND incorporation_document_id IS NOT NULL)),
  CHECK (ura_registration_status <> 'REGISTERED' OR ura_document_id IS NOT NULL),
  CHECK (pdpo_registration_status <> 'REGISTERED' OR pdpo_document_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS company_legal_profile_events (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  actor_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('PROFILE_CREATED','PROFILE_UPDATED')),
  changed_fields_json TEXT NOT NULL,
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_company_legal_profile_events_company
  ON company_legal_profile_events(company_id,created_at DESC);
CREATE TRIGGER IF NOT EXISTS company_legal_profile_events_no_update
BEFORE UPDATE ON company_legal_profile_events
BEGIN SELECT RAISE(ABORT,'company_legal_profile_events_are_immutable'); END;
CREATE TRIGGER IF NOT EXISTS company_legal_profile_events_no_delete
BEFORE DELETE ON company_legal_profile_events
BEGIN SELECT RAISE(ABORT,'company_legal_profile_events_are_immutable'); END;

CREATE TRIGGER IF NOT EXISTS company_legal_profile_evidence_guard_insert
BEFORE INSERT ON company_legal_profiles
WHEN
  (NEW.incorporation_status='REGISTERED' AND NOT EXISTS (
    SELECT 1 FROM governance_documents d WHERE d.id=NEW.incorporation_document_id
      AND d.company_id=NEW.company_id AND d.document_type='CERTIFICATE_OF_INCORPORATION'
      AND d.verification_status='VERIFIED'
  ))
  OR (NEW.ura_registration_status='REGISTERED' AND NOT EXISTS (
    SELECT 1 FROM governance_documents d WHERE d.id=NEW.ura_document_id
      AND d.company_id=NEW.company_id AND d.document_type='URA_TIN_CERTIFICATE'
      AND d.verification_status='VERIFIED'
  ))
  OR (NEW.pdpo_registration_status='REGISTERED' AND NOT EXISTS (
    SELECT 1 FROM governance_documents d WHERE d.id=NEW.pdpo_document_id
      AND d.company_id=NEW.company_id AND d.document_type='PDPO_REGISTRATION_CERTIFICATE'
      AND d.verification_status='VERIFIED'
  ))
BEGIN SELECT RAISE(ABORT,'REGISTERED_STATUS_REQUIRES_VERIFIED_DOCUMENT'); END;

CREATE TRIGGER IF NOT EXISTS company_legal_profile_evidence_guard_update
BEFORE UPDATE ON company_legal_profiles
WHEN
  (NEW.incorporation_status='REGISTERED' AND NOT EXISTS (
    SELECT 1 FROM governance_documents d WHERE d.id=NEW.incorporation_document_id
      AND d.company_id=NEW.company_id AND d.document_type='CERTIFICATE_OF_INCORPORATION'
      AND d.verification_status='VERIFIED'
  ))
  OR (NEW.ura_registration_status='REGISTERED' AND NOT EXISTS (
    SELECT 1 FROM governance_documents d WHERE d.id=NEW.ura_document_id
      AND d.company_id=NEW.company_id AND d.document_type='URA_TIN_CERTIFICATE'
      AND d.verification_status='VERIFIED'
  ))
  OR (NEW.pdpo_registration_status='REGISTERED' AND NOT EXISTS (
    SELECT 1 FROM governance_documents d WHERE d.id=NEW.pdpo_document_id
      AND d.company_id=NEW.company_id AND d.document_type='PDPO_REGISTRATION_CERTIFICATE'
      AND d.verification_status='VERIFIED'
  ))
BEGIN SELECT RAISE(ABORT,'REGISTERED_STATUS_REQUIRES_VERIFIED_DOCUMENT'); END;

CREATE TABLE IF NOT EXISTS compliance_obligations (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  obligation_code TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 180),
  authority TEXT NOT NULL CHECK (length(trim(authority)) BETWEEN 2 AND 120),
  category TEXT NOT NULL CHECK (category IN ('CORPORATE','TAX','DATA_PROTECTION','EMPLOYMENT','LICENSING','FINANCIAL','OTHER')),
  jurisdiction_code TEXT NOT NULL DEFAULT 'UG',
  applicability_status TEXT NOT NULL DEFAULT 'UNVERIFIED'
    CHECK (applicability_status IN ('UNVERIFIED','APPLICABLE','NOT_APPLICABLE')),
  workflow_status TEXT NOT NULL DEFAULT 'OPEN'
    CHECK (workflow_status IN ('OPEN','IN_PROGRESS','FILED','NOT_APPLICABLE')),
  due_on TEXT,
  recurrence TEXT NOT NULL DEFAULT 'ONCE'
    CHECK (recurrence IN ('ONCE','MONTHLY','QUARTERLY','ANNUAL','OTHER')),
  responsible_membership_id TEXT REFERENCES staff_memberships(id),
  official_source_url TEXT,
  filing_reference TEXT,
  evidence_document_id TEXT REFERENCES governance_documents(id),
  completed_at TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(company_id,id),
  UNIQUE(company_id,obligation_code),
  CHECK (
    (workflow_status='NOT_APPLICABLE' AND applicability_status='NOT_APPLICABLE')
    OR (workflow_status<>'NOT_APPLICABLE' AND applicability_status<>'NOT_APPLICABLE')
  ),
  CHECK (
    workflow_status<>'FILED'
    OR (applicability_status='APPLICABLE' AND evidence_document_id IS NOT NULL AND completed_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_compliance_obligations_due
  ON compliance_obligations(company_id,applicability_status,workflow_status,due_on);
CREATE INDEX IF NOT EXISTS idx_compliance_obligations_owner
  ON compliance_obligations(company_id,responsible_membership_id,workflow_status);

CREATE TABLE IF NOT EXISTS compliance_obligation_events (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  obligation_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'OBLIGATION_CREATED','APPLICABILITY_CONFIRMED','STATUS_CHANGED',
    'DUE_DATE_CHANGED','OWNER_CHANGED','EVIDENCE_ATTACHED','OBLIGATION_UPDATED'
  )),
  previous_state_json TEXT,
  next_state_json TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (length(trim(reason)) >= 4),
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(company_id,obligation_id) REFERENCES compliance_obligations(company_id,id)
);
CREATE INDEX IF NOT EXISTS idx_compliance_obligation_events_timeline
  ON compliance_obligation_events(company_id,obligation_id,created_at DESC);
CREATE TRIGGER IF NOT EXISTS compliance_obligation_events_no_update
BEFORE UPDATE ON compliance_obligation_events
BEGIN SELECT RAISE(ABORT,'compliance_obligation_events_are_immutable'); END;
CREATE TRIGGER IF NOT EXISTS compliance_obligation_events_no_delete
BEFORE DELETE ON compliance_obligation_events
BEGIN SELECT RAISE(ABORT,'compliance_obligation_events_are_immutable'); END;

CREATE TABLE IF NOT EXISTS governance_document_events (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  document_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('DOCUMENT_REGISTERED','DOCUMENT_VERIFIED','DOCUMENT_REJECTED')),
  previous_status TEXT,
  next_status TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (length(trim(reason)) >= 4),
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(company_id,document_id) REFERENCES governance_documents(company_id,id)
);
CREATE INDEX IF NOT EXISTS idx_governance_document_events_timeline
  ON governance_document_events(company_id,document_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS governance_document_event_type_once
  ON governance_document_events(company_id,document_id,event_type);
CREATE TRIGGER IF NOT EXISTS governance_document_events_no_update
BEFORE UPDATE ON governance_document_events
BEGIN SELECT RAISE(ABORT,'governance_document_events_are_immutable'); END;
CREATE TRIGGER IF NOT EXISTS governance_document_events_no_delete
BEFORE DELETE ON governance_document_events
BEGIN SELECT RAISE(ABORT,'governance_document_events_are_immutable'); END;

CREATE TRIGGER IF NOT EXISTS governance_document_verification_guard
BEFORE UPDATE OF verification_status ON governance_documents
WHEN OLD.verification_status<>'UNVERIFIED'
BEGIN SELECT RAISE(ABORT,'governance_document_verification_is_terminal'); END;


CREATE TRIGGER IF NOT EXISTS governance_document_file_company_guard_insert
BEFORE INSERT ON governance_documents
WHEN NOT EXISTS (
  SELECT 1 FROM stored_files f
   WHERE f.id=NEW.stored_file_id AND f.company_id=NEW.company_id
     AND f.classification IN ('INTERNAL','CONFIDENTIAL','RESTRICTED')
     AND f.size_bytes>0
)
BEGIN SELECT RAISE(ABORT,'PRIVATE_COMPANY_FILE_REQUIRED'); END;

CREATE TRIGGER IF NOT EXISTS governance_document_file_company_guard_update
BEFORE UPDATE OF company_id,stored_file_id ON governance_documents
WHEN NOT EXISTS (
  SELECT 1 FROM stored_files f
   WHERE f.id=NEW.stored_file_id AND f.company_id=NEW.company_id
     AND f.classification IN ('INTERNAL','CONFIDENTIAL','RESTRICTED')
     AND f.size_bytes>0
)
BEGIN SELECT RAISE(ABORT,'PRIVATE_COMPANY_FILE_REQUIRED'); END;

CREATE TRIGGER IF NOT EXISTS governance_document_independent_reviewer_guard
BEFORE UPDATE OF verification_status ON governance_documents
WHEN OLD.verification_status='UNVERIFIED'
 AND (
   NEW.verified_by IS NULL
   OR NEW.verified_by=OLD.uploaded_by
   OR NEW.verified_at IS NULL
   OR length(trim(COALESCE(NEW.verification_reason,'')))<4
 )
BEGIN SELECT RAISE(ABORT,'INDEPENDENT_DOCUMENT_REVIEWER_REQUIRED'); END;

CREATE TRIGGER IF NOT EXISTS compliance_responsible_membership_guard_insert
BEFORE INSERT ON compliance_obligations
WHEN NEW.responsible_membership_id IS NOT NULL
 AND NOT EXISTS (
   SELECT 1 FROM staff_memberships sm
    WHERE sm.id=NEW.responsible_membership_id
      AND sm.company_id=NEW.company_id
      AND sm.status='ACTIVE'
 )
BEGIN SELECT RAISE(ABORT,'ACTIVE_COMPANY_MEMBERSHIP_REQUIRED'); END;

CREATE TRIGGER IF NOT EXISTS compliance_responsible_membership_guard_update
BEFORE UPDATE OF responsible_membership_id,company_id ON compliance_obligations
WHEN NEW.responsible_membership_id IS NOT NULL
 AND NOT EXISTS (
   SELECT 1 FROM staff_memberships sm
    WHERE sm.id=NEW.responsible_membership_id
      AND sm.company_id=NEW.company_id
      AND sm.status='ACTIVE'
 )
BEGIN SELECT RAISE(ABORT,'ACTIVE_COMPANY_MEMBERSHIP_REQUIRED'); END;

CREATE TRIGGER IF NOT EXISTS compliance_filed_obligation_guard_insert
BEFORE INSERT ON compliance_obligations
WHEN NEW.workflow_status='FILED'
 AND (
   NEW.applicability_status<>'APPLICABLE'
   OR NEW.evidence_document_id IS NULL
   OR NEW.completed_at IS NULL
   OR NOT EXISTS (
     SELECT 1 FROM governance_documents d
      WHERE d.company_id=NEW.company_id
        AND d.id=NEW.evidence_document_id
        AND d.verification_status='VERIFIED'
   )
 )
BEGIN SELECT RAISE(ABORT,'FILED_REQUIRES_VERIFIED_EVIDENCE'); END;

CREATE TRIGGER IF NOT EXISTS compliance_filed_obligation_guard
BEFORE UPDATE OF workflow_status ON compliance_obligations
WHEN NEW.workflow_status='FILED'
 AND (
   NEW.applicability_status<>'APPLICABLE'
   OR NEW.evidence_document_id IS NULL
   OR NEW.completed_at IS NULL
   OR NOT EXISTS (
     SELECT 1 FROM governance_documents d
      WHERE d.company_id=NEW.company_id
        AND d.id=NEW.evidence_document_id
        AND d.verification_status='VERIFIED'
   )
 )
BEGIN SELECT RAISE(ABORT,'FILED_REQUIRES_VERIFIED_EVIDENCE'); END;

-- Checksum covers the DDL above and excludes this migration-ledger insert.
INSERT INTO opoint_schema_migrations (version, checksum_sha256, applied_at)
VALUES ('0013_company_governance_compliance', 'edc0866e5e7db5c455a48b9572cfd37c72e03f97c0d731f5672f8ab371489687', CURRENT_TIMESTAMP);
