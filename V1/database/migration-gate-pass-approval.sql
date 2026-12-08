-- Gate pass manager approval workflow
ALTER TABLE gate_pass ADD COLUMN IF NOT EXISTS approval_status VARCHAR(32);
UPDATE gate_pass SET approval_status = 'approved' WHERE approval_status IS NULL;
ALTER TABLE gate_pass ALTER COLUMN approval_status SET DEFAULT 'pending';
ALTER TABLE gate_pass ALTER COLUMN approval_status SET NOT NULL;
