-- Unique TraceBar codes for product hierarchy + optional receipt link (traceability)

CREATE SEQUENCE IF NOT EXISTS tracebar_product_item_code_seq START WITH 1;
CREATE SEQUENCE IF NOT EXISTS tracebar_product_node_item_code_seq START WITH 1;

ALTER TABLE product_record ADD COLUMN IF NOT EXISTS item_code VARCHAR(40);
UPDATE product_record
SET item_code = 'PRD-' || lpad(nextval('tracebar_product_item_code_seq')::text, 6, '0')
WHERE item_code IS NULL;
ALTER TABLE product_record ALTER COLUMN item_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS product_record_item_code_key ON product_record (item_code);

ALTER TABLE product_node ADD COLUMN IF NOT EXISTS item_code VARCHAR(40);
UPDATE product_node
SET item_code = 'NODE-' || lpad(nextval('tracebar_product_node_item_code_seq')::text, 6, '0')
WHERE item_code IS NULL;
ALTER TABLE product_node ALTER COLUMN item_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS product_node_item_code_key ON product_node (item_code);

-- Receipt → product or any tree node (all NULL = legacy receipt)
ALTER TABLE receipt ADD COLUMN IF NOT EXISTS trace_kind VARCHAR(8);
ALTER TABLE receipt ADD COLUMN IF NOT EXISTS trace_product_id UUID REFERENCES product_record (id) ON DELETE SET NULL;
ALTER TABLE receipt ADD COLUMN IF NOT EXISTS trace_node_id UUID REFERENCES product_node (id) ON DELETE SET NULL;

ALTER TABLE receipt DROP CONSTRAINT IF EXISTS receipt_trace_kind_chk;
ALTER TABLE receipt
  ADD CONSTRAINT receipt_trace_kind_chk CHECK (
    trace_kind IS NULL OR trace_kind IN ('product', 'node')
  );

ALTER TABLE receipt DROP CONSTRAINT IF EXISTS receipt_trace_ids_chk;

-- Fix rows that would violate receipt_trace_ids_chk (legacy / partial trace data).
UPDATE receipt
SET trace_kind = NULL,
    trace_product_id = NULL,
    trace_node_id = NULL
WHERE trace_kind IS NOT NULL
  AND trace_kind NOT IN ('product', 'node');

UPDATE receipt
SET trace_product_id = NULL,
    trace_node_id = NULL
WHERE trace_kind IS NULL
  AND (trace_product_id IS NOT NULL OR trace_node_id IS NOT NULL);

UPDATE receipt
SET trace_node_id = NULL
WHERE trace_kind = 'product';

UPDATE receipt
SET trace_product_id = NULL
WHERE trace_kind = 'node';

UPDATE receipt
SET trace_kind = NULL,
    trace_product_id = NULL,
    trace_node_id = NULL
WHERE trace_kind = 'product' AND trace_product_id IS NULL;

UPDATE receipt
SET trace_kind = NULL,
    trace_product_id = NULL,
    trace_node_id = NULL
WHERE trace_kind = 'node' AND trace_node_id IS NULL;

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

CREATE INDEX IF NOT EXISTS idx_receipt_trace_product_id ON receipt (trace_product_id);
CREATE INDEX IF NOT EXISTS idx_receipt_trace_node_id ON receipt (trace_node_id);
