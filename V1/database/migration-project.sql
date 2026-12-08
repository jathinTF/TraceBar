-- Project master + receipt links (run on existing TraceBar DBs).
-- Requires: public.receipt, public.set_updated_at()

CREATE SEQUENCE IF NOT EXISTS tracebar_project_seq START WITH 2001;

CREATE TABLE IF NOT EXISTS project (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'on_hold', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_status ON project (status);
CREATE INDEX IF NOT EXISTS idx_project_created_at ON project (created_at DESC);

DROP TRIGGER IF EXISTS trg_project_updated_at ON project;
CREATE TRIGGER trg_project_updated_at
BEFORE UPDATE ON project
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS project_receipt (
  project_id UUID NOT NULL REFERENCES project (id) ON DELETE CASCADE,
  receipt_id UUID NOT NULL REFERENCES receipt (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (project_id, receipt_id)
);

CREATE INDEX IF NOT EXISTS idx_project_receipt_receipt_id ON project_receipt (receipt_id);
