-- Optional URL on hierarchy child nodes (subsystems).

ALTER TABLE product_node ADD COLUMN IF NOT EXISTS url TEXT;
