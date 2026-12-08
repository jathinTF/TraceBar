-- Rename users.role to user_type (run once on existing databases).
ALTER TABLE users RENAME COLUMN role TO user_type;
