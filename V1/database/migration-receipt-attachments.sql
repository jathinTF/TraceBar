-- Receipt file attachments (product / installation). Run once on existing databases.
-- Files are stored under data/receipt-attachments/{receipt_id}/{attachment_id}.

CREATE TABLE IF NOT EXISTS receipt_attachment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES receipt (id) ON DELETE CASCADE,
  kind VARCHAR(32) NOT NULL CHECK (kind IN ('product', 'installation')),
  original_filename TEXT NOT NULL,
  content_type VARCHAR(255) NOT NULL DEFAULT 'application/octet-stream',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_receipt_attachment_receipt_id ON receipt_attachment (receipt_id);
