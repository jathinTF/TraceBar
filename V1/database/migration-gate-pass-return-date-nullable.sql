-- Allow non-returnable gate passes without an expected return date.
ALTER TABLE gate_pass ALTER COLUMN return_date DROP NOT NULL;
