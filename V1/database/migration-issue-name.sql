-- Optional label for an issue (separate from auto issue_number and item name).
ALTER TABLE issue ADD COLUMN IF NOT EXISTS issue_name VARCHAR(300) NOT NULL DEFAULT '';
