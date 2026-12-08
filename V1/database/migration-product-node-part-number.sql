-- Optional part number on hierarchy child nodes (subsystems).

ALTER TABLE product_node ADD COLUMN IF NOT EXISTS part_number VARCHAR(128);
