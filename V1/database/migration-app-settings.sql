-- Application-wide limits (Manager-only via API). Run once against your database.

CREATE TABLE IF NOT EXISTS app_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  max_users INTEGER CHECK (max_users IS NULL OR max_users >= 1),
  access_start_date DATE,
  access_end_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO app_settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;
