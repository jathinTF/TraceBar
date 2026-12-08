-- Store user_type as 'Employee' or 'Manager' (run once on existing DBs).
UPDATE users
SET user_type = 'Employee'
WHERE LOWER(TRIM(user_type)) IN ('staff', 'employee');

UPDATE users
SET user_type = 'Manager'
WHERE LOWER(TRIM(user_type)) IN ('manager', 'admin');

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_user_type_check;

ALTER TABLE users
  ADD CONSTRAINT users_user_type_check CHECK (user_type IN ('Employee', 'Manager'));

ALTER TABLE users
  ALTER COLUMN user_type SET DEFAULT 'Employee';
