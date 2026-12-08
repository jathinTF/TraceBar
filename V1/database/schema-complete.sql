-- TraceBar — full PostgreSQL schema (all tables, sequences, functions, triggers).
-- Usage:
--   1) createdb tracebar_db   (or your DB name)
--   2) psql -U your_user -d tracebar_db -f database/schema-complete.sql
-- Safe to re-run on existing DBs: uses IF NOT EXISTS / OR REPLACE where appropriate.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- Document number sequences (APIs use these on INSERT)
-- ---------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS tracebar_receipt_seq START WITH 10021;
CREATE SEQUENCE IF NOT EXISTS tracebar_issue_seq START WITH 5001;
CREATE SEQUENCE IF NOT EXISTS tracebar_repair_seq START WITH 7001;
CREATE SEQUENCE IF NOT EXISTS tracebar_repair_rcpt_seq START WITH 9001;
CREATE SEQUENCE IF NOT EXISTS tracebar_gate_pass_seq START WITH 3001;
CREATE SEQUENCE IF NOT EXISTS tracebar_project_seq START WITH 2001;

-- ---------------------------------------------------------------------------
-- EAN-13 helpers for receipt_unit barcodes (RCP-NNNNN + unit index)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION tracebar_ean13_from_twelve(twelve text) RETURNS text AS $$
DECLARE
  i int;
  s int := 0;
  d int;
  chk int;
BEGIN
  IF length(twelve) <> 12 OR twelve !~ '^\d{12}$' THEN
    RAISE EXCEPTION 'tracebar_ean13_from_twelve: need 12 digits';
  END IF;
  FOR i IN 1..12 LOOP
    d := substring(twelve FROM i FOR 1)::int;
    IF (i - 1) % 2 = 0 THEN
      s := s + d;
    ELSE
      s := s + d * 3;
    END IF;
  END LOOP;
  chk := (10 - (s % 10)) % 10;
  RETURN twelve || chk::text;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION tracebar_ean13_for_receipt_unit(receipt_number text, unit_index integer)
RETURNS text AS $$
DECLARE
  seq_text text;
  seq_num bigint;
  rseq6 text;
  u5 text;
  twelve text;
BEGIN
  IF unit_index < 1 OR unit_index > 99999 THEN
    RAISE EXCEPTION 'unit_index out of range';
  END IF;
  seq_text := (regexp_match(trim(receipt_number), '^[Rr][Cc][Pp]-(\d+)$'))[1];
  IF seq_text IS NULL THEN
    RAISE EXCEPTION 'invalid receipt_number %', receipt_number;
  END IF;
  seq_num := seq_text::bigint % 1000000;
  rseq6 := lpad(seq_num::text, 6, '0');
  u5 := lpad(unit_index::text, 5, '0');
  twelve := '2' || rseq6 || u5;
  RETURN tracebar_ean13_from_twelve(twelve);
END;
$$ LANGUAGE plpgsql STABLE;

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(80),
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  user_type VARCHAR(30) NOT NULL DEFAULT 'Employee' CHECK (user_type IN ('Employee', 'Manager')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  employee_photo_url TEXT,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique
  ON users (LOWER(username))
  WHERE username IS NOT NULL AND TRIM(username) <> '';

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE PROCEDURE set_updated_at();

-- ---------------------------------------------------------------------------
-- Password reset OTP (forgot-password flow; see /api/auth/password-reset)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS admin_password_reset_otp (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_normalized VARCHAR(255) NOT NULL,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_password_reset_otp_email_created
  ON admin_password_reset_otp (email_normalized, created_at DESC);

-- ---------------------------------------------------------------------------
-- supplier
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS supplier (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(200) NOT NULL,
  contact_person VARCHAR(120),
  contact_number VARCHAR(40),
  email VARCHAR(255),
  address TEXT,
  city VARCHAR(120),
  country VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_supplier_updated_at ON supplier;
CREATE TRIGGER trg_supplier_updated_at
BEFORE UPDATE ON supplier
FOR EACH ROW
EXECUTE PROCEDURE set_updated_at();

-- ---------------------------------------------------------------------------
-- receipt
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS receipt (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL REFERENCES supplier (id) ON DELETE RESTRICT,
  bill_number VARCHAR(80) NOT NULL,
  receipt_number VARCHAR(64) NOT NULL UNIQUE,
  item_name VARCHAR(300) NOT NULL,
  item_quantity NUMERIC(18, 4),
  item_serial_number VARCHAR(120),
  bill_date DATE NOT NULL,
  received_date DATE NOT NULL,
  delivery_address TEXT,
  unit_price NUMERIC(18, 4),
  item_code VARCHAR(80),
  item_part_number VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_receipt_supplier_id ON receipt (supplier_id);
CREATE INDEX IF NOT EXISTS idx_receipt_bill_date ON receipt (bill_date);

DROP TRIGGER IF EXISTS trg_receipt_updated_at ON receipt;
CREATE TRIGGER trg_receipt_updated_at
BEFORE UPDATE ON receipt
FOR EACH ROW
EXECUTE PROCEDURE set_updated_at();

-- ---------------------------------------------------------------------------
-- receipt_unit (one row per physical unit; unique EAN-13 barcode)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS receipt_unit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES receipt (id) ON DELETE CASCADE,
  unit_index INTEGER NOT NULL CHECK (unit_index >= 1),
  barcode VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (receipt_id, unit_index),
  UNIQUE (barcode)
);

CREATE INDEX IF NOT EXISTS idx_receipt_unit_receipt_id ON receipt_unit (receipt_id);

-- ---------------------------------------------------------------------------
-- receipt_attachment (files under data/receipt-attachments/…)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS receipt_attachment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES receipt (id) ON DELETE CASCADE,
  kind VARCHAR(32) NOT NULL CHECK (kind IN ('product', 'installation')),
  original_filename TEXT NOT NULL,
  content_type VARCHAR(255) NOT NULL DEFAULT 'application/octet-stream',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_receipt_attachment_receipt_id ON receipt_attachment (receipt_id);

-- ---------------------------------------------------------------------------
-- issue
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS issue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES receipt (id) ON DELETE RESTRICT,
  issue_number VARCHAR(64) NOT NULL UNIQUE,
  issue_name VARCHAR(300) NOT NULL DEFAULT '',
  issue_date DATE NOT NULL,
  item_name VARCHAR(300) NOT NULL,
  qty NUMERIC(18, 4) NOT NULL,
  item_code VARCHAR(80),
  item_part_number VARCHAR(120),
  barcode VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_issue_receipt_id ON issue (receipt_id);
CREATE INDEX IF NOT EXISTS idx_issue_issue_date ON issue (issue_date);

DROP TRIGGER IF EXISTS trg_issue_updated_at ON issue;
CREATE TRIGGER trg_issue_updated_at
BEFORE UPDATE ON issue
FOR EACH ROW
EXECUTE PROCEDURE set_updated_at();

-- ---------------------------------------------------------------------------
-- repair
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS repair (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES issue (id) ON DELETE RESTRICT,
  repair_number VARCHAR(64) NOT NULL UNIQUE,
  document_date DATE NOT NULL,
  delivery_date DATE,
  problem_description TEXT,
  repair_quantity NUMERIC(18, 4),
  issue_quantity NUMERIC(18, 4),
  address TEXT,
  item_name VARCHAR(300),
  item_part_number VARCHAR(120),
  item_serial_number VARCHAR(120),
  barcode VARCHAR(120),
  status VARCHAR(40) NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_repair_issue_id ON repair (issue_id);
CREATE INDEX IF NOT EXISTS idx_repair_document_date ON repair (document_date);

DROP TRIGGER IF EXISTS trg_repair_updated_at ON repair;
CREATE TRIGGER trg_repair_updated_at
BEFORE UPDATE ON repair
FOR EACH ROW
EXECUTE PROCEDURE set_updated_at();

-- ---------------------------------------------------------------------------
-- repairreceipt (base + extended form columns in one definition)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS repairreceipt (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  repair_id UUID NOT NULL REFERENCES repair (id) ON DELETE RESTRICT,
  ref_no VARCHAR(64) NOT NULL UNIQUE,
  received_date DATE NOT NULL,
  received_qty NUMERIC(18, 4) NOT NULL,
  item_name VARCHAR(300),
  supplier VARCHAR(200),
  receipt_ref VARCHAR(80),
  problem_description TEXT,
  delivery_address TEXT,
  item_part_number VARCHAR(120),
  item_serial_number VARCHAR(120),
  barcode VARCHAR(120),
  issue_qty NUMERIC(18, 4),
  repair_qty NUMERIC(18, 4),
  comments TEXT,
  document_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_repairreceipt_repair_id ON repairreceipt (repair_id);

DROP TRIGGER IF EXISTS trg_repairreceipt_updated_at ON repairreceipt;
CREATE TRIGGER trg_repairreceipt_updated_at
BEFORE UPDATE ON repairreceipt
FOR EACH ROW
EXECUTE PROCEDURE set_updated_at();

-- ---------------------------------------------------------------------------
-- gate_pass (return_date nullable; approval_status for workflow)
-- ---------------------------------------------------------------------------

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
  approval_status VARCHAR(32) NOT NULL DEFAULT 'pending',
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
EXECUTE PROCEDURE set_updated_at();

-- ---------------------------------------------------------------------------
-- project (masters: group stock receipts under a named effort)
-- ---------------------------------------------------------------------------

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
EXECUTE PROCEDURE set_updated_at();

CREATE TABLE IF NOT EXISTS project_receipt (
  project_id UUID NOT NULL REFERENCES project (id) ON DELETE CASCADE,
  receipt_id UUID NOT NULL REFERENCES receipt (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (project_id, receipt_id)
);

CREATE INDEX IF NOT EXISTS idx_project_receipt_receipt_id ON project_receipt (receipt_id);

-- ---------------------------------------------------------------------------
-- Application settings (Manager: user cap, access window)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS app_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  max_users INTEGER CHECK (max_users IS NULL OR max_users >= 1),
  access_start_date DATE,
  access_end_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO app_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Product hierarchy (Product → SS → LRU → SRU)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS product_record (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  part_number VARCHAR(128) NOT NULL,
  name VARCHAR(256) NOT NULL,
  description TEXT,
  nsn VARCHAR(64),
  cage_code VARCHAR(16),
  program VARCHAR(128),
  revision VARCHAR(32),
  applicability VARCHAR(256),
  end_item BOOLEAN NOT NULL DEFAULT false,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT product_record_part_number_key UNIQUE (part_number)
);

CREATE TABLE IF NOT EXISTS product_ss (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES product_record (id) ON DELETE CASCADE,
  designation VARCHAR(128) NOT NULL,
  name VARCHAR(256),
  ata_chapter VARCHAR(32),
  install_bay VARCHAR(128),
  weight_kg NUMERIC(14, 4),
  environmental_category VARCHAR(64),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_lru (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ss_id UUID NOT NULL REFERENCES product_ss (id) ON DELETE CASCADE,
  part_number VARCHAR(128) NOT NULL,
  name VARCHAR(256),
  serial_no VARCHAR(128),
  lot_number VARCHAR(64),
  ata_reference VARCHAR(64),
  maintenance_level VARCHAR(32),
  shelf_life_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_sru (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lru_id UUID NOT NULL REFERENCES product_lru (id) ON DELETE CASCADE,
  part_number VARCHAR(128) NOT NULL,
  name VARCHAR(256),
  vendor_cage VARCHAR(16),
  vendor_part_no VARCHAR(128),
  unit_of_issue VARCHAR(16),
  interchange_code VARCHAR(32),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_ss_product_id_idx ON product_ss (product_id);
CREATE INDEX IF NOT EXISTS product_lru_ss_id_idx ON product_lru (ss_id);
CREATE INDEX IF NOT EXISTS product_sru_lru_id_idx ON product_sru (lru_id);

CREATE SEQUENCE IF NOT EXISTS tracebar_product_item_code_seq START WITH 1;
CREATE SEQUENCE IF NOT EXISTS tracebar_product_ss_item_code_seq START WITH 1;
CREATE SEQUENCE IF NOT EXISTS tracebar_product_lru_item_code_seq START WITH 1;
CREATE SEQUENCE IF NOT EXISTS tracebar_product_sru_item_code_seq START WITH 1;

ALTER TABLE product_record ADD COLUMN IF NOT EXISTS item_code VARCHAR(40);
UPDATE product_record
SET item_code = 'PRD-' || lpad(nextval('tracebar_product_item_code_seq')::text, 6, '0')
WHERE item_code IS NULL;
ALTER TABLE product_record ALTER COLUMN item_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS product_record_item_code_key ON product_record (item_code);

ALTER TABLE product_ss ADD COLUMN IF NOT EXISTS item_code VARCHAR(40);
UPDATE product_ss
SET item_code = 'SS-' || lpad(nextval('tracebar_product_ss_item_code_seq')::text, 6, '0')
WHERE item_code IS NULL;
ALTER TABLE product_ss ALTER COLUMN item_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS product_ss_item_code_key ON product_ss (item_code);

ALTER TABLE product_lru ADD COLUMN IF NOT EXISTS item_code VARCHAR(40);
UPDATE product_lru
SET item_code = 'LRU-' || lpad(nextval('tracebar_product_lru_item_code_seq')::text, 6, '0')
WHERE item_code IS NULL;
ALTER TABLE product_lru ALTER COLUMN item_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS product_lru_item_code_key ON product_lru (item_code);

ALTER TABLE product_sru ADD COLUMN IF NOT EXISTS item_code VARCHAR(40);
UPDATE product_sru
SET item_code = 'SRU-' || lpad(nextval('tracebar_product_sru_item_code_seq')::text, 6, '0')
WHERE item_code IS NULL;
ALTER TABLE product_sru ALTER COLUMN item_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS product_sru_item_code_key ON product_sru (item_code);

ALTER TABLE receipt ADD COLUMN IF NOT EXISTS trace_kind VARCHAR(8);
ALTER TABLE receipt ADD COLUMN IF NOT EXISTS trace_product_id UUID REFERENCES product_record (id) ON DELETE SET NULL;
ALTER TABLE receipt ADD COLUMN IF NOT EXISTS trace_ss_id UUID REFERENCES product_ss (id) ON DELETE SET NULL;
ALTER TABLE receipt ADD COLUMN IF NOT EXISTS trace_lru_id UUID REFERENCES product_lru (id) ON DELETE SET NULL;
ALTER TABLE receipt ADD COLUMN IF NOT EXISTS trace_sru_id UUID REFERENCES product_sru (id) ON DELETE SET NULL;

ALTER TABLE receipt DROP CONSTRAINT IF EXISTS receipt_trace_kind_chk;
ALTER TABLE receipt
  ADD CONSTRAINT receipt_trace_kind_chk CHECK (
    trace_kind IS NULL OR trace_kind IN ('product', 'ss', 'lru', 'sru')
  );

ALTER TABLE receipt DROP CONSTRAINT IF EXISTS receipt_trace_ids_chk;
ALTER TABLE receipt
  ADD CONSTRAINT receipt_trace_ids_chk CHECK (
    (
      trace_kind IS NULL
      AND trace_product_id IS NULL
      AND trace_ss_id IS NULL
      AND trace_lru_id IS NULL
      AND trace_sru_id IS NULL
    )
    OR (
      trace_kind = 'product'
      AND trace_product_id IS NOT NULL
      AND trace_ss_id IS NULL
      AND trace_lru_id IS NULL
      AND trace_sru_id IS NULL
    )
    OR (
      trace_kind = 'ss'
      AND trace_product_id IS NULL
      AND trace_ss_id IS NOT NULL
      AND trace_lru_id IS NULL
      AND trace_sru_id IS NULL
    )
    OR (
      trace_kind = 'lru'
      AND trace_product_id IS NULL
      AND trace_ss_id IS NULL
      AND trace_lru_id IS NOT NULL
      AND trace_sru_id IS NULL
    )
    OR (
      trace_kind = 'sru'
      AND trace_product_id IS NULL
      AND trace_ss_id IS NULL
      AND trace_lru_id IS NULL
      AND trace_sru_id IS NOT NULL
    )
  );

CREATE INDEX IF NOT EXISTS idx_receipt_trace_product_id ON receipt (trace_product_id);
CREATE INDEX IF NOT EXISTS idx_receipt_trace_ss_id ON receipt (trace_ss_id);
CREATE INDEX IF NOT EXISTS idx_receipt_trace_lru_id ON receipt (trace_lru_id);
CREATE INDEX IF NOT EXISTS idx_receipt_trace_sru_id ON receipt (trace_sru_id);

-- ---------------------------------------------------------------------------
-- Optional seed: Manager login (same as init.sql)
-- Email: admin@tracebar.com  Password: Admin@123
-- ---------------------------------------------------------------------------

INSERT INTO users (username, first_name, last_name, full_name, email, password_hash, user_type, is_active, email_verified)
VALUES (
  'admin',
  'TraceBar',
  'Admin',
  'TraceBar Admin',
  'admin@tracebar.com',
  '$2b$10$GHa/uFHG22OnonfXkiESy..Om/Vdj.YUxjDTcnFB7O8Q7ZkSTxXye',
  'Manager',
  TRUE,
  TRUE
)
ON CONFLICT (email) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Backfill: one receipt_unit per existing receipt with no units yet
-- ---------------------------------------------------------------------------

INSERT INTO receipt_unit (receipt_id, unit_index, barcode)
SELECT r.id, 1, tracebar_ean13_for_receipt_unit(r.receipt_number, 1)
FROM receipt r
WHERE NOT EXISTS (SELECT 1 FROM receipt_unit u WHERE u.receipt_id = r.id)
ON CONFLICT (receipt_id, unit_index) DO NOTHING;
