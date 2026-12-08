-- Product master: end items + n-level child tree (product_node)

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
