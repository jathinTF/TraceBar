-- Add optional unique username for registration (run once on existing DBs).
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS username VARCHAR(80);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique
  ON users (LOWER(username))
  WHERE username IS NOT NULL AND TRIM(username) <> '';
