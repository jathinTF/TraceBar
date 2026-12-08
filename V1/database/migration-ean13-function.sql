-- EAN-13 check-digit helper (used by tracebar_ean13_for_receipt_unit).
CREATE OR REPLACE FUNCTION tracebar_ean13_from_twelve(twelve text) RETURNS text AS $$
DECLARE
  i int;
  s int := 0;
  d int;
  chk int;
BEGIN
  IF length(twelve) <> 12 OR twelve !~ '^\d{12}$' THEN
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
$$ LANGUAGE plpgsql IMMUTABLE;
