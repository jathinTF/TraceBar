-- Depends on tracebar_ean13_from_twelve. Encodes receipt RCP-NNNNN + unit index into EAN-13 (see src/lib/ean13.ts).
CREATE OR REPLACE FUNCTION tracebar_ean13_for_receipt_unit(receipt_number text, unit_index integer)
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
  seq_text := (regexp_match(trim(receipt_number), '^[Rr][Cc][Pp]-(\d+)$'))[1];
  IF seq_text IS NULL THEN
    RAISE EXCEPTION 'invalid receipt_number %', receipt_number;
  END IF;
  seq_num := seq_text::bigint % 1000000;
  rseq6 := lpad(seq_num::text, 6, '0');
  u5 := lpad(unit_index::text, 5, '0');
  twelve := '2' || rseq6 || u5;
  RETURN tracebar_ean13_from_twelve(twelve);
END;
$$ LANGUAGE plpgsql STABLE;
