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
  const missing = ["POSTGRES_HOST", "POSTGRES_USER", "POSTGRES_DB"].filter(
    (k) => !process.env[k] || String(process.env[k]).trim() === "",
  );
  if (missing.length) {
    throw new Error(
      "Missing env: " +
        missing.join(", ") +
        " — use: npx dotenv-cli -e .env.local -- node scripts/migrate-product-node-tree.cjs",
    );
  }

  const file = path.join(__dirname, "..", "database", "migration-product-node-tree.sql");
  const raw = fs.readFileSync(file, "utf8");
  const statements = splitStatements(raw);
  for (const stmt of statements) {
    try {
      await pool.query(stmt + ";");
    } catch (e) {
      const code = e && typeof e === "object" && "code" in e ? e.code : "";
      const msg = e && typeof e === "object" && "message" in e ? String(e.message) : "";
      const legacyReceiptCol =
        code === "42703" && /trace_(ss|lru|sru)_id/.test(stmt);
      // Older product_ss / product_lru / product_sru schemas omit item_code; skip copy.
      const legacySsLruSruCol =
        code === "42703" && /product_(ss|lru|sru)/.test(stmt);
      const legacyProductTable =
        code === "42P01" && /product_(ss|lru|sru)/.test(stmt);
      const duplicateObject = code === "42710";
      const alreadyExistsConstraint =
        code === "42710" ||
        (code === "42701" && /already exists/i.test(msg));
      if (
        legacyReceiptCol ||
        legacySsLruSruCol ||
        legacyProductTable ||
        duplicateObject ||
        alreadyExistsConstraint
      ) {
        continue;
      }
      throw e;
    }
  }
  console.log("Product node tree migration OK:", statements.length, "statement(s).");
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
