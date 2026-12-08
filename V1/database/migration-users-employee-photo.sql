-- Optional employee/profile photo URL or object storage key (run once on existing DBs).
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS employee_photo_url TEXT;
