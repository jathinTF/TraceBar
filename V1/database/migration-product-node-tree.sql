-- Replace fixed SS / LRU / SRU levels with an n-level product_node tree.

CREATE SEQUENCE IF NOT EXISTS tracebar_product_node_item_code_seq START WITH 1;

CREATE TABLE IF NOT EXISTS product_node (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES product_record (id) ON DELETE CASCADE,
  parent_node_id UUID REFERENCES product_node (id) ON DELETE CASCADE,
  code VARCHAR(128) NOT NULL,
  name VARCHAR(256),
  item_code VARCHAR(40),
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT product_node_not_self_parent CHECK (parent_node_id IS DISTINCT FROM id)
);

CREATE INDEX IF NOT EXISTS product_node_product_id_idx ON product_node (product_id);
CREATE INDEX IF NOT EXISTS product_node_parent_node_id_idx ON product_node (parent_node_id);

-- Migrate legacy SS rows (direct children of product)
INSERT INTO product_node (id, product_id, parent_node_id, code, name, item_code, notes, created_at, updated_at)
SELECT s.id, s.product_id, NULL, s.designation, s.name, s.item_code, s.notes, s.created_at, s.updated_at
FROM product_ss s
WHERE NOT EXISTS (SELECT 1 FROM product_node n WHERE n.id = s.id)
ON CONFLICT (id) DO NOTHING;

-- Migrate legacy LRU rows (child of SS node)
INSERT INTO product_node (id, product_id, parent_node_id, code, name, item_code, notes, created_at, updated_at)
SELECT l.id, ss.product_id, l.ss_id,
  l.part_number, l.name, l.item_code, l.notes, l.created_at, l.updated_at
FROM product_lru l
JOIN product_ss ss ON ss.id = l.ss_id
WHERE NOT EXISTS (SELECT 1 FROM product_node n WHERE n.id = l.id)
ON CONFLICT (id) DO NOTHING;

-- Migrate legacy SRU rows (child of LRU node)
INSERT INTO product_node (id, product_id, parent_node_id, code, name, item_code, notes, created_at, updated_at)
SELECT r.id, ss.product_id, r.lru_id,
  r.part_number, r.name, r.item_code, r.notes, r.created_at, r.updated_at
FROM product_sru r
JOIN product_lru l ON l.id = r.lru_id
JOIN product_ss ss ON ss.id = l.ss_id
WHERE NOT EXISTS (SELECT 1 FROM product_node n WHERE n.id = r.id)
ON CONFLICT (id) DO NOTHING;

-- Backfill item codes on migrated nodes
UPDATE product_node
SET item_code = 'NODE-' || lpad(nextval('tracebar_product_node_item_code_seq')::text, 6, '0')
WHERE item_code IS NULL;

ALTER TABLE product_node ALTER COLUMN item_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS product_node_item_code_key ON product_node (item_code);

-- Receipt trace: single node FK for tree rows (product rows still use trace_product_id)
ALTER TABLE receipt ADD COLUMN IF NOT EXISTS trace_node_id UUID REFERENCES product_node (id) ON DELETE SET NULL;

ALTER TABLE receipt DROP CONSTRAINT IF EXISTS receipt_trace_kind_chk;
ALTER TABLE receipt DROP CONSTRAINT IF EXISTS receipt_trace_ids_chk;

UPDATE receipt SET trace_node_id = trace_ss_id
WHERE trace_kind = 'ss' AND trace_ss_id IS NOT NULL AND trace_node_id IS NULL;

UPDATE receipt SET trace_node_id = trace_lru_id
WHERE trace_kind = 'lru' AND trace_lru_id IS NOT NULL AND trace_node_id IS NULL;

UPDATE receipt SET trace_node_id = trace_sru_id
WHERE trace_kind = 'sru' AND trace_sru_id IS NOT NULL AND trace_node_id IS NULL;

UPDATE receipt SET trace_ss_id = NULL, trace_lru_id = NULL, trace_sru_id = NULL
WHERE trace_node_id IS NOT NULL;

UPDATE receipt SET trace_kind = 'node'
WHERE trace_node_id IS NOT NULL AND trace_kind IN ('ss', 'lru', 'sru');

UPDATE receipt SET trace_kind = 'node'
WHERE trace_node_id IS NOT NULL AND trace_kind NOT IN ('product', 'node');

ALTER TABLE receipt
  ADD CONSTRAINT receipt_trace_kind_chk CHECK (
    trace_kind IS NULL OR trace_kind IN ('product', 'node')
  );

ALTER TABLE receipt DROP CONSTRAINT IF EXISTS receipt_trace_ss_id_fkey;
ALTER TABLE receipt DROP CONSTRAINT IF EXISTS receipt_trace_lru_id_fkey;
ALTER TABLE receipt DROP CONSTRAINT IF EXISTS receipt_trace_sru_id_fkey;
ALTER TABLE receipt DROP COLUMN IF EXISTS trace_ss_id;
ALTER TABLE receipt DROP COLUMN IF EXISTS trace_lru_id;
ALTER TABLE receipt DROP COLUMN IF EXISTS trace_sru_id;

UPDATE receipt
SET trace_kind = NULL,
    trace_product_id = NULL,
    trace_node_id = NULL
WHERE NOT (
  (
    trace_kind IS NULL
    AND trace_product_id IS NULL
    AND trace_node_id IS NULL
  )
  OR (
    trace_kind = 'product'
    AND trace_product_id IS NOT NULL
    AND trace_node_id IS NULL
  )
  OR (
    trace_kind = 'node'
    AND trace_node_id IS NOT NULL
    AND trace_product_id IS NULL
  )
);

ALTER TABLE receipt
  ADD CONSTRAINT receipt_trace_ids_chk CHECK (
    (
      trace_kind IS NULL
      AND trace_product_id IS NULL
      AND trace_node_id IS NULL
    )
    OR (
      trace_kind = 'product'
      AND trace_product_id IS NOT NULL
      AND trace_node_id IS NULL
    )
    OR (
      trace_kind = 'node'
      AND trace_node_id IS NOT NULL
      AND trace_product_id IS NULL
    )
  );

CREATE INDEX IF NOT EXISTS idx_receipt_trace_node_id ON receipt (trace_node_id);

DROP TABLE IF EXISTS product_sru;
DROP TABLE IF EXISTS product_lru;
DROP TABLE IF EXISTS product_ss;
