-- Run once if POST /api/receipts (or other document APIs) fails with
-- "relation tracebar_receipt_seq does not exist" — e.g. DB was created
-- before these sequences were added to init.sql.

CREATE SEQUENCE IF NOT EXISTS tracebar_receipt_seq START WITH 10021;
CREATE SEQUENCE IF NOT EXISTS tracebar_issue_seq START WITH 5001;
CREATE SEQUENCE IF NOT EXISTS tracebar_repair_seq START WITH 7001;
CREATE SEQUENCE IF NOT EXISTS tracebar_repair_rcpt_seq START WITH 9001;
CREATE SEQUENCE IF NOT EXISTS tracebar_gate_pass_seq START WITH 3001;
CREATE SEQUENCE IF NOT EXISTS tracebar_project_seq START WITH 2001;
