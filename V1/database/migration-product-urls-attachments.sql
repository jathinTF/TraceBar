-- Multiple URLs and file attachments for products and subsystems.

CREATE TABLE IF NOT EXISTS product_record_url (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES product_record (id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS product_record_url_product_id_idx ON product_record_url (product_id);

CREATE TABLE IF NOT EXISTS product_node_url (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id UUID NOT NULL REFERENCES product_node (id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS product_node_url_node_id_idx ON product_node_url (node_id);

INSERT INTO product_node_url (node_id, url, sort_order)
SELECT n.id, trim(n.url), 0
FROM product_node n
WHERE n.url IS NOT NULL
  AND trim(n.url) <> ''
  AND NOT EXISTS (SELECT 1 FROM product_node_url u WHERE u.node_id = n.id);

CREATE TABLE IF NOT EXISTS hierarchy_attachment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID REFERENCES product_record (id) ON DELETE CASCADE,
  node_id UUID REFERENCES product_node (id) ON DELETE CASCADE,
  original_filename VARCHAR(500) NOT NULL,
  content_type VARCHAR(128) NOT NULL DEFAULT 'application/octet-stream',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT hierarchy_attachment_one_owner CHECK (
    (product_id IS NOT NULL AND node_id IS NULL)
    OR (product_id IS NULL AND node_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS hierarchy_attachment_product_id_idx ON hierarchy_attachment (product_id);
CREATE INDEX IF NOT EXISTS hierarchy_attachment_node_id_idx ON hierarchy_attachment (node_id);
