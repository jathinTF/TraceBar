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

async function main() {
  const file = path.join(__dirname, "..", "database", "migration-document-sequences.sql");
  const raw = fs.readFileSync(file, "utf8");
  const statements = (raw.match(/CREATE SEQUENCE[^;]+;/gi) ?? []).map((s) => s.trim());
  if (statements.length === 0) {
    throw new Error("No CREATE SEQUENCE statements found in " + file);
  }
  for (const sql of statements) {
    await pool.query(sql);
  }
  const fnFile = path.join(__dirname, "..", "database", "migration-ean13-function.sql");
  if (fs.existsSync(fnFile)) {
    await pool.query(fs.readFileSync(fnFile, "utf8"));
    console.log("EAN-13 helper function OK.");
  }
  const fnReceipt = path.join(__dirname, "..", "database", "migration-ean13-for-receipt-unit.sql");
  if (fs.existsSync(fnReceipt)) {
    await pool.query(fs.readFileSync(fnReceipt, "utf8"));
    console.log("EAN-13 receipt/unit function OK.");
  }
  console.log("Document sequences OK:", statements.length, "statement(s).");
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
