import { Pool } from "pg";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === null || String(value).trim().length === 0) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return String(value).trim();
}

/** Bundled portable Postgres uses trust auth (empty password is valid). */
function postgresPassword(): string {
  if (process.env.POSTGRES_PASSWORD !== undefined) {
    return String(process.env.POSTGRES_PASSWORD);
  }
  return "";
}

const pool = new Pool({
  host: requireEnv("POSTGRES_HOST"),
  port: Number(process.env.POSTGRES_PORT ?? "5432"),
  user: requireEnv("POSTGRES_USER"),
  password: postgresPassword(),
  database: requireEnv("POSTGRES_DB"),
});

export { pool };
