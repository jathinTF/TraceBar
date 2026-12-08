/**
 * Sets every receipt_unit.barcode from receipt_number + unit_index (structured EAN-13).
 * Run after deploying tracebar_ean13_for_receipt_unit (npm run db:sequences).
 * Warning: updates barcodes referenced elsewhere (e.g. issues); adjust those rows if needed.
 */
const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.POSTGRES_HOST,
  port: Number(process.env.POSTGRES_PORT ?? "5432"),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
});

async function main() {
  const result = await pool.query(`
UPDATE receipt_unit ru
SET barcode = tracebar_ean13_for_receipt_unit(r.receipt_number, ru.unit_index)
FROM receipt r
WHERE r.id = ru.receipt_id`);
  console.log("Updated receipt_unit rows:", result.rowCount);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
