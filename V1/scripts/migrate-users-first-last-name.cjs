const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");

const pool = new Pool({
  host: process.env.POSTGRES_HOST,
  port: Number(process.env.POSTGRES_PORT ?? "5432"),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
});

function stripLineComments(sql) {
  return sql
    .split("\n")
    .filter((line) => !/^\s*--/.test(line))
    .join("\n");
}

function splitStatements(sql) {
  return stripLineComments(sql)
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function main() {
  const missing = ["POSTGRES_HOST", "POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_DB"].filter(
    (k) => !process.env[k] || String(process.env[k]).trim() === "",
  );
  if (missing.length) {
    throw new Error(
      "Missing env: " +
        missing.join(", ") +
        " — use: npx dotenv-cli -e .env.local -- node scripts/migrate-users-first-last-name.cjs",
    );
  }

  const file = path.join(__dirname, "..", "database", "migration-users-first-last-name.sql");
  const raw = fs.readFileSync(file, "utf8");
  const statements = splitStatements(raw);
  for (const stmt of statements) {
    await pool.query(stmt + ";");
  }
  console.log("Users first/last name migration OK:", statements.length, "statement(s).");
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
