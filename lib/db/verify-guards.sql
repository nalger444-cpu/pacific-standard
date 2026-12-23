-- Proves the database guards in 0001_guards.sql actually fire.
-- Run against a scratch database that has had all migrations applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f lib/db/verify-guards.sql
--
-- Every check prints PASS or raises. CI runs this after applying migrations
-- (.github/workflows/ci.yml), so a guard that stops working fails the build.

\set ON_ERROR_STOP on
SET client_min_messages = NOTICE;

BEGIN;

-- ------------------------------------------------------------------
-- Fixtures
-- ------------------------------------------------------------------
INSERT INTO customers (id, name, email, customer_type)
VALUES ('11111111-1111-1111-1111-111111111111', 'Test Agent', 'agent@example.com', 'agent');

INSERT INTO properties (id, customer_id, address_line_1, city, postal_code, year_built)
VALUES ('22222222-2222-2222-2222-222222222222',
        '11111111-1111-1111-1111-111111111111',
        '1 Test Way', 'Mission Viejo', '92691', 1974);

INSERT INTO properties (id, customer_id, address_line_1, city, postal_code, year_built)
VALUES ('22222222-2222-2222-2222-222222222223',
        '11111111-1111-1111-1111-111111111111',
        '2 Test Way', 'Mission Viejo', '92691', NULL);

INSERT INTO projects (id, property_id, customer_id, reference, title)
VALUES ('33333333-3333-3333-3333-333333333333',
        '22222222-2222-2222-2222-222222222222',
        '11111111-1111-1111-1111-111111111111',
        'PS-TEST-0001', 'Guard verification project');

INSERT INTO estimates (id, project_id, number)
VALUES ('44444444-4444-4444-4444-444444444444',
        '33333333-3333-3333-3333-333333333333', 'EST-TEST-0001');

INSERT INTO estimate_versions (id, estimate_id, version_no, total_cents, scope_description, terms_version)
VALUES ('55555555-5555-5555-5555-555555555555',
        '44444444-4444-4444-4444-444444444444', 1, 60000, 'Fill and touch up', 'v1');

-- ------------------------------------------------------------------
-- L1 — built_pre_1978 is derived, and NULL year counts as pre-1978
-- ------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT built_pre_1978 FROM properties WHERE year_built = 1974) IS NOT TRUE THEN
    RAISE EXCEPTION 'FAIL: 1974 build should be pre-1978';
  END IF;
  IF (SELECT built_pre_1978 FROM properties WHERE year_built IS NULL) IS NOT TRUE THEN
    RAISE EXCEPTION 'FAIL: unknown year built must be treated as pre-1978';
  END IF;
  RAISE NOTICE 'PASS  L1  built_pre_1978 derived correctly, NULL treated as pre-1978';
END $$;

-- ------------------------------------------------------------------
-- C2 — approving an estimate recomputes the project aggregate
-- ------------------------------------------------------------------
INSERT INTO approvals (estimate_version_id, project_id, decision, approver_name, terms_version, scope_snapshot)
VALUES ('55555555-5555-5555-5555-555555555555',
        '33333333-3333-3333-3333-333333333333',
        'approved', 'Test Agent', 'v1', 'Fill and touch up');

DO $$
DECLARE v integer;
BEGIN
  SELECT aggregate_price_cents INTO v FROM projects WHERE reference = 'PS-TEST-0001';
  IF v <> 60000 THEN
    RAISE EXCEPTION 'FAIL: aggregate should be 60000 after approval, got %', v;
  END IF;
  RAISE NOTICE 'PASS  C2  approval recomputed project aggregate to %', v;
END $$;

-- ------------------------------------------------------------------
-- C2 — an approved change order is included in the aggregate
-- ------------------------------------------------------------------
INSERT INTO change_orders (project_id, number, description, amount_cents, status)
VALUES ('33333333-3333-3333-3333-333333333333', 'CO-TEST-0001', 'Extra room', 15000, 'approved');

DO $$
DECLARE v integer;
BEGIN
  SELECT aggregate_price_cents INTO v FROM projects WHERE reference = 'PS-TEST-0001';
  IF v <> 75000 THEN
    RAISE EXCEPTION 'FAIL: aggregate should be 75000 with change order, got %', v;
  END IF;
  RAISE NOTICE 'PASS  C2  approved change order included, aggregate now %', v;
END $$;

-- ------------------------------------------------------------------
-- C3 — the ceiling guard blocks a project reaching $1,000
-- ------------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    INSERT INTO change_orders (project_id, number, description, amount_cents, status)
    VALUES ('33333333-3333-3333-3333-333333333333', 'CO-TEST-0002', 'Over the line', 25000, 'approved');
    RAISE EXCEPTION 'FAIL: ceiling guard did not block an aggregate of $1,000';
  EXCEPTION
    WHEN check_violation THEN
      RAISE NOTICE 'PASS  C3  ceiling guard blocked aggregate at $1,000 (check_violation)';
  END;
END $$;

-- ------------------------------------------------------------------
-- C3 — one cent under the statutory figure is allowed
-- ------------------------------------------------------------------
DO $$
DECLARE v integer;
BEGIN
  INSERT INTO change_orders (project_id, number, description, amount_cents, status)
  VALUES ('33333333-3333-3333-3333-333333333333', 'CO-TEST-0003', 'Just under', 24999, 'approved');
  SELECT aggregate_price_cents INTO v FROM projects WHERE reference = 'PS-TEST-0001';
  IF v <> 99999 THEN
    RAISE EXCEPTION 'FAIL: expected 99999, got %', v;
  END IF;
  RAISE NOTICE 'PASS  C3  $999.99 allowed — statute requires strictly under $1,000';
  DELETE FROM change_orders WHERE number = 'CO-TEST-0003';
END $$;

-- ------------------------------------------------------------------
-- C3 — an override must carry a substantive written reason
-- ------------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    UPDATE projects SET ceiling_override_reason = 'too big'
     WHERE reference = 'PS-TEST-0001';
    RAISE EXCEPTION 'FAIL: a short override reason was accepted';
  EXCEPTION
    WHEN check_violation THEN
      RAISE NOTICE 'PASS  C3  short override reason rejected';
  END;

  UPDATE projects
     SET ceiling_override_reason = 'Confirmed with CSLB these are two separate projects, 2027-03-14.'
   WHERE reference = 'PS-TEST-0001';
  RAISE NOTICE 'PASS  C3  substantive override reason accepted';
END $$;

-- ------------------------------------------------------------------
-- D4 — a referred-out project must say where and why
-- ------------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    UPDATE projects SET status = 'referred_out' WHERE reference = 'PS-TEST-0001';
    RAISE EXCEPTION 'FAIL: referred_out accepted without a destination or reason';
  EXCEPTION
    WHEN check_violation THEN
      RAISE NOTICE 'PASS  D4  referred_out requires destination and reason';
  END;
END $$;

-- ------------------------------------------------------------------
-- A1 / ADR-10 — a frozen estimate version is immutable
-- ------------------------------------------------------------------
UPDATE estimate_versions SET frozen_at = now()
 WHERE id = '55555555-5555-5555-5555-555555555555';

DO $$
BEGIN
  BEGIN
    UPDATE estimate_versions SET total_cents = 1
     WHERE id = '55555555-5555-5555-5555-555555555555';
    RAISE EXCEPTION 'FAIL: a frozen estimate version was modified';
  EXCEPTION
    WHEN integrity_constraint_violation THEN
      RAISE NOTICE 'PASS  A1  frozen estimate version rejected a price change';
  END;

  -- The PDF key may still be written, because it is rendered after the freeze.
  UPDATE estimate_versions SET pdf_storage_key = 'estimates/test.pdf'
   WHERE id = '55555555-5555-5555-5555-555555555555';
  RAISE NOTICE 'PASS  A1  pdf_storage_key still writable after freezing';
END $$;

-- ------------------------------------------------------------------
-- A1 — line items of a frozen version are frozen with it
-- ------------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    INSERT INTO estimate_line_items
      (estimate_version_id, description, unit_price_cents, total_cents, kind)
    VALUES ('55555555-5555-5555-5555-555555555555', 'Sneaky extra', 5000, 5000, 'add_on');
    RAISE EXCEPTION 'FAIL: a line item was added to a frozen version';
  EXCEPTION
    WHEN integrity_constraint_violation THEN
      RAISE NOTICE 'PASS  A1  line items of a frozen version are immutable';
  END;
END $$;

-- ------------------------------------------------------------------
-- A4 — an invoice may not exceed the approved project total
-- ------------------------------------------------------------------
DO $$
DECLARE v_approved integer;
BEGIN
  SELECT aggregate_price_cents INTO v_approved FROM projects WHERE reference = 'PS-TEST-0001';

  BEGIN
    INSERT INTO invoices (project_id, number, total_cents, status)
    VALUES ('33333333-3333-3333-3333-333333333333', 'INV-TEST-0001', v_approved + 1, 'sent');
    RAISE EXCEPTION 'FAIL: an invoice above the approved total was accepted';
  EXCEPTION
    WHEN integrity_constraint_violation THEN
      RAISE NOTICE 'PASS  A4  invoice above approved total rejected';
  END;

  INSERT INTO invoices (project_id, number, total_cents, status)
  VALUES ('33333333-3333-3333-3333-333333333333', 'INV-TEST-0002', v_approved, 'sent');
  RAISE NOTICE 'PASS  A4  invoice at the approved total accepted';

  -- A draft may be built up before approval lands.
  INSERT INTO invoices (project_id, number, total_cents, status)
  VALUES ('33333333-3333-3333-3333-333333333333', 'INV-TEST-0003', v_approved + 50000, 'draft');
  RAISE NOTICE 'PASS  A4  draft invoice exempt from the approved-total check';
END $$;

-- ------------------------------------------------------------------
-- Append-only tables
-- ------------------------------------------------------------------
INSERT INTO activity_log (actor_kind, entity_type, entity_id, action)
VALUES ('system', 'project', '33333333-3333-3333-3333-333333333333', 'verify');

DO $$
BEGIN
  BEGIN
    UPDATE activity_log SET action = 'tampered' WHERE action = 'verify';
    RAISE EXCEPTION 'FAIL: activity_log accepted an UPDATE';
  EXCEPTION
    WHEN integrity_constraint_violation THEN
      RAISE NOTICE 'PASS  --  activity_log rejected UPDATE';
  END;

  BEGIN
    DELETE FROM activity_log WHERE action = 'verify';
    RAISE EXCEPTION 'FAIL: activity_log accepted a DELETE';
  EXCEPTION
    WHEN integrity_constraint_violation THEN
      RAISE NOTICE 'PASS  --  activity_log rejected DELETE';
  END;
END $$;

INSERT INTO project_screenings (project_id, permit_required, lead_paint_posture)
VALUES ('33333333-3333-3333-3333-333333333333', 'no', 'under_minor_threshold');

DO $$
BEGIN
  BEGIN
    UPDATE project_screenings SET notes = 'tampered'
     WHERE project_id = '33333333-3333-3333-3333-333333333333';
    RAISE EXCEPTION 'FAIL: project_screenings accepted an UPDATE';
  EXCEPTION
    WHEN integrity_constraint_violation THEN
      RAISE NOTICE 'PASS  --  project_screenings rejected UPDATE (append-only, latest wins)';
  END;
END $$;

-- ------------------------------------------------------------------
-- Money is non-negative
-- ------------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    INSERT INTO payments (invoice_id, amount_cents, method)
    SELECT id, -100, 'card' FROM invoices WHERE number = 'INV-TEST-0002';
    RAISE EXCEPTION 'FAIL: a negative payment was accepted';
  EXCEPTION
    WHEN check_violation THEN
      RAISE NOTICE 'PASS  --  negative money rejected';
  END;
END $$;

-- ------------------------------------------------------------------
-- RLS is enabled everywhere
-- ------------------------------------------------------------------
DO $$
DECLARE v_without integer;
BEGIN
  SELECT count(*) INTO v_without
    FROM pg_tables
   WHERE schemaname = 'public' AND NOT rowsecurity;
  IF v_without > 0 THEN
    RAISE EXCEPTION 'FAIL: % public table(s) have RLS disabled', v_without;
  END IF;
  RAISE NOTICE 'PASS  ADR-8  RLS enabled on every public table';
END $$;

ROLLBACK;
