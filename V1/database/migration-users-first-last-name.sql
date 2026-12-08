-- Persist first/last name from registration (run once on existing DBs).
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS first_name VARCHAR(100);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS last_name VARCHAR(100);

UPDATE users
SET
  first_name = left(
    coalesce(nullif(trim(split_part(trim(full_name), ' ', 1)), ''), ''),
    100
  ),
  last_name = left(
    CASE
      WHEN position(' ' IN trim(full_name)) > 0 THEN
        trim(substring(trim(full_name) FROM position(' ' IN trim(full_name)) + 1))
      ELSE
        ''
    END,
    100
  )
WHERE first_name IS NULL OR last_name IS NULL;

ALTER TABLE users
  ALTER COLUMN first_name SET NOT NULL,
  ALTER COLUMN last_name SET NOT NULL;
