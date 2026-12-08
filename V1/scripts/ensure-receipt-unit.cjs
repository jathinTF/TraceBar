const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.POSTGRES_HOST,
  port: Number(process.env.POSTGRES_PORT ?? "5432"),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
});

const fromTwelveSql = `CREATE OR REPLACE FUNCTION tracebar_ean13_from_twelve(twelve text) RETURNS text AS $$
DECLARE
  i int;
  s int := 0;
  d int;
  chk int;
BEGIN
  IF length(twelve) <> 12 OR twelve !~ '^\\d{12}$' THEN
    RAISE EXCEPTION 'tracebar_ean13_from_twelve: need 12 digits';
  END IF;
  FOR i IN 1..12 LOOP
    d := substring(twelve FROM i FOR 1)::int;
    IF (i - 1) % 2 = 0 THEN
      s := s + d;
    ELSE
      s := s + d * 3;
    END IF;
  END LOOP;
  chk := (10 - (s % 10)) % 10;
  RETURN twelve || chk::text;
END;
$$ LANGUAGE plpgsql IMMUTABLE`;

const forReceiptSql = `CREATE OR REPLACE FUNCTION tracebar_ean13_for_receipt_unit(receipt_number text, unit_index integer)
RETURNS text AS $$
DECLARE
  seq_text text;
  seq_num bigint;
  rseq6 text;
  u5 text;
  twelve text;
BEGIN
  IF unit_index < 1 OR unit_index > 99999 THEN
    RAISE EXCEPTION 'unit_index out of range';
  END IF;
  seq_text := (regexp_match(trim(receipt_number), '^[Rr][Cc][Pp]-(\\d+)$'))[1];
  IF seq_text IS NULL THEN
    RAISE EXCEPTION 'invalid receipt_number %', receipt_number;
  END IF;
  seq_num := seq_text::bigint % 1000000;
  rseq6 := lpad(seq_num::text, 6, '0');
  u5 := lpad(unit_index::text, 5, '0');
  twelve := '2' || rseq6 || u5;
  RETURN tracebar_ean13_from_twelve(twelve);
END;
$$ LANGUAGE plpgsql STABLE`;

async function main() {
  await pool.query(fromTwelveSql);
  await pool.query(forReceiptSql);
  await pool.query(`
CREATE TABLE IF NOT EXISTS receipt_unit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES receipt (id) ON DELETE CASCADE,
  unit_index INTEGER NOT NULL CHECK (unit_index >= 1),
  barcode VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (receipt_id, unit_index),
  UNIQUE (barcode)
)`);

  await pool.query(`
CREATE INDEX IF NOT EXISTS idx_receipt_unit_receipt_id ON receipt_unit (receipt_id)`);

  await pool.query(`
INSERT INTO receipt_unit (receipt_id, unit_index, barcode)
SELECT r.id, 1, tracebar_ean13_for_receipt_unit(r.receipt_number, 1)
FROM receipt r
WHERE NOT EXISTS (SELECT 1 FROM receipt_unit u WHERE u.receipt_id = r.id)
ON CONFLICT (receipt_id, unit_index) DO NOTHING`);

  console.log("receipt_unit table, EAN-13 functions, and backfill OK.");
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
