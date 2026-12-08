-- Gate pass table (run if your database predates this feature).
-- Requires: public.issue, public.set_updated_at() from database/init.sql

CREATE SEQUENCE IF NOT EXISTS tracebar_gate_pass_seq START WITH 3001;

CREATE TABLE IF NOT EXISTS gate_pass (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID REFERENCES issue (id) ON DELETE SET NULL,
  gate_pass_number VARCHAR(64) NOT NULL UNIQUE,
  gate_pass_date DATE NOT NULL,
  issue_number_text VARCHAR(64),
  item_name VARCHAR(300),
  issue_quantity NUMERIC(18, 4),
  receipt_number VARCHAR(64),
  supplier VARCHAR(200),
  return_type VARCHAR(32) NOT NULL,
  return_date DATE,
  recipient VARCHAR(200),
  contact VARCHAR(120),
  location_details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_gate_pass_updated_at ON gate_pass;
CREATE TRIGGER trg_gate_pass_updated_at
BEFORE UPDATE ON gate_pass
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();
