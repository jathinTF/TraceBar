/**
 * Apply product table migrations using .env.local (portable / dev).
 * No psql.exe required — uses the pg package.
 */
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const root = path.resolve(__dirname, "..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  }
}

function applyBundledPostgresEnv() {
  process.env.USE_BUNDLED_POSTGRES = "1";
  process.env.POSTGRES_HOST = "127.0.0.1";
  process.env.POSTGRES_PORT = "54329";
  process.env.POSTGRES_USER = "tracebar";
  process.env.POSTGRES_PASSWORD = "";
  process.env.POSTGRES_DB = "tracebar_db";
}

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

async function runSqlFile(pool, relativePath) {
  const file = path.join(root, relativePath);
  const raw = fs.readFileSync(file, "utf8");
  const statements = splitStatements(raw);
  for (const stmt of statements) {
    await pool.query(`${stmt};`);
  }
  console.log(`OK: ${path.basename(file)} (${statements.length} statement(s))`);
}

loadEnvFile(path.join(root, ".env.local"));

const useBundled =
  process.env.USE_BUNDLED_POSTGRES === "1" ||
  process.env.USE_BUNDLED_POSTGRES === "true";
if (useBundled) {
  applyBundledPostgresEnv();
}

const host = process.env.POSTGRES_HOST?.trim() || "127.0.0.1";
const port = Number(process.env.POSTGRES_PORT ?? "5432");
const user = process.env.POSTGRES_USER?.trim();
const database = process.env.POSTGRES_DB?.trim();
const password =
  process.env.POSTGRES_PASSWORD !== undefined ? String(process.env.POSTGRES_PASSWORD) : "";

if (!user || !database) {
  console.error("Missing POSTGRES_USER or POSTGRES_DB in .env.local");
  process.exit(1);
}

console.log(`Connecting: ${user}@${host}:${port}/${database}`);

const pool = new Pool({ host, port, user, password, database });

async function main() {
  try {
    await pool.query("SELECT 1");
  } catch (e) {
    console.error("");
    console.error("Cannot connect to PostgreSQL.");
    console.error(e instanceof Error ? e.message : e);
    console.error("");
    if (useBundled) {
      console.error("Bundled mode (USE_BUNDLED_POSTGRES=1) uses port 54329.");
      console.error("Start TraceBar once, or run Apply-Product-Tables.bat after Start-TraceBar.bat");
      console.error("has started bundled PostgreSQL.");
    } else {
      console.error("Check POSTGRES_HOST / POSTGRES_PORT in .env.local and ensure PostgreSQL is running.");
    }
    process.exit(1);
  }

  await runSqlFile(pool, "database/migration-product-hierarchy.sql");
  await runSqlFile(pool, "database/migration-product-item-code-receipt-trace.sql");
  const legacy = await pool.query(
    "SELECT to_regclass('public.product_ss') IS NOT NULL AS present",
  );
  if (legacy.rows[0]?.present) {
    await runSqlFile(pool, "database/migration-product-node-tree.sql");
  }
  await runSqlFile(pool, "database/migration-product-node-part-number.sql");
  await runSqlFile(pool, "database/migration-product-node-url.sql");
  await runSqlFile(pool, "database/migration-product-urls-attachments.sql");

  const flag = path.join(root, "data", ".tracebar-product-migrations");
  fs.mkdirSync(path.dirname(flag), { recursive: true });
  fs.writeFileSync(flag, "");

  console.log("");
  console.log("Product tables installed. Restart TraceBar and open Products.");
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
