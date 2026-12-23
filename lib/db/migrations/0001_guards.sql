-- Guards: check constraints, triggers, and RLS that Drizzle cannot express.
-- See docs/03-compliance-to-product.md and docs/02-data-model.md.
--
-- These are the database half of enforcement. The server actions block first,
-- with a clear message; these exist so that a future script, migration, or
-- careless query cannot quietly create an illegal record.

--> statement-breakpoint
-- ===================================================================
-- Money is non-negative everywhere (ADR-7)
-- ===================================================================
ALTER TABLE "estimate_versions"
  ADD CONSTRAINT "estimate_versions_money_non_negative" CHECK (
    labor_cents >= 0 AND materials_cents >= 0 AND travel_fee_cents >= 0
    AND add_ons_cents >= 0 AND discount_cents >= 0 AND tax_cents >= 0
    AND total_cents >= 0
  );
--> statement-breakpoint
ALTER TABLE "estimate_line_items"
  ADD CONSTRAINT "estimate_line_items_money_non_negative" CHECK (
    unit_price_cents >= 0 AND total_cents >= 0
  );
--> statement-breakpoint
ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_money_non_negative" CHECK (
    subtotal_cents >= 0 AND materials_cents >= 0 AND tax_cents >= 0 AND total_cents >= 0
  );
--> statement-breakpoint
ALTER TABLE "payments"
  ADD CONSTRAINT "payments_money_non_negative" CHECK (amount_cents >= 0 AND fee_cents >= 0);
--> statement-breakpoint
ALTER TABLE "change_orders"
  ADD CONSTRAINT "change_orders_money_non_negative" CHECK (amount_cents >= 0);
--> statement-breakpoint
ALTER TABLE "projects"
  ADD CONSTRAINT "projects_aggregate_non_negative" CHECK (aggregate_price_cents >= 0);

--> statement-breakpoint
-- ===================================================================
-- C3 — the project ceiling guard
--
-- California B&P §7048 requires the aggregate contract price for labor,
-- materials, and all other items to be STRICTLY UNDER $1,000 to rely on the
-- minor-work exemption. 100000 cents is the statutory figure and must stay in
-- step with COMPLIANCE.projectCeilingCents in config/compliance.ts.
--
-- The coupling is deliberate: changing a legal threshold should require a
-- reviewed migration, not a one-line config edit.
-- ===================================================================
ALTER TABLE "projects"
  ADD CONSTRAINT "projects_ceiling_guard" CHECK (
    aggregate_price_cents < 100000
    OR exemption_basis <> 'minor_work_under_threshold'
    OR ceiling_override_reason IS NOT NULL
  );

--> statement-breakpoint
-- An override must carry a substantive written reason, matching the 20-character
-- minimum the server-side guard enforces.
ALTER TABLE "projects"
  ADD CONSTRAINT "projects_override_reason_substantive" CHECK (
    ceiling_override_reason IS NULL OR length(btrim(ceiling_override_reason)) >= 20
  );

--> statement-breakpoint
ALTER TABLE "projects"
  ADD CONSTRAINT "projects_same_project_decision_valid" CHECK (
    same_project_decision IS NULL OR same_project_decision IN ('same', 'separate')
  );

--> statement-breakpoint
-- A referred-out project must say where and why (D4).
ALTER TABLE "projects"
  ADD CONSTRAINT "projects_referred_out_documented" CHECK (
    status <> 'referred_out'
    OR (referred_out_to IS NOT NULL AND referred_out_reason IS NOT NULL)
  );

--> statement-breakpoint
-- ===================================================================
-- C2 — recompute the project aggregate from approved facts only
-- ===================================================================
CREATE OR REPLACE FUNCTION recompute_project_aggregate(p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_estimate integer;
  v_change_orders integer;
BEGIN
  -- The most recent approved estimate version for this project.
  SELECT ev.total_cents
    INTO v_estimate
    FROM approvals a
    JOIN estimate_versions ev ON ev.id = a.estimate_version_id
   WHERE a.project_id = p_project_id
     AND a.decision = 'approved'
   ORDER BY a.approved_at DESC
   LIMIT 1;

  SELECT COALESCE(SUM(amount_cents), 0)
    INTO v_change_orders
    FROM change_orders
   WHERE project_id = p_project_id
     AND status = 'approved';

  UPDATE projects
     SET aggregate_price_cents = COALESCE(v_estimate, 0) + COALESCE(v_change_orders, 0),
         updated_at = now()
   WHERE id = p_project_id;
END;
$$;

--> statement-breakpoint
CREATE OR REPLACE FUNCTION trg_recompute_project_aggregate()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM recompute_project_aggregate(COALESCE(NEW.project_id, OLD.project_id));
  RETURN NULL;
END;
$$;

--> statement-breakpoint
CREATE TRIGGER approvals_recompute_aggregate
AFTER INSERT OR UPDATE OR DELETE ON "approvals"
FOR EACH ROW EXECUTE FUNCTION trg_recompute_project_aggregate();

--> statement-breakpoint
CREATE TRIGGER change_orders_recompute_aggregate
AFTER INSERT OR UPDATE OR DELETE ON "change_orders"
FOR EACH ROW EXECUTE FUNCTION trg_recompute_project_aggregate();

--> statement-breakpoint
-- ===================================================================
-- A1 / ADR-10 — a sent estimate version is immutable
--
-- Only pdf_storage_key may be written after freezing, because the PDF is
-- rendered immediately after the freeze.
-- ===================================================================
CREATE OR REPLACE FUNCTION enforce_frozen_estimate_version()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.frozen_at IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.estimate_id      IS DISTINCT FROM OLD.estimate_id
  OR NEW.version_no       IS DISTINCT FROM OLD.version_no
  OR NEW.labor_cents      IS DISTINCT FROM OLD.labor_cents
  OR NEW.materials_cents  IS DISTINCT FROM OLD.materials_cents
  OR NEW.travel_fee_cents IS DISTINCT FROM OLD.travel_fee_cents
  OR NEW.add_ons_cents    IS DISTINCT FROM OLD.add_ons_cents
  OR NEW.discount_cents   IS DISTINCT FROM OLD.discount_cents
  OR NEW.tax_cents        IS DISTINCT FROM OLD.tax_cents
  OR NEW.total_cents      IS DISTINCT FROM OLD.total_cents
  OR NEW.scope_description IS DISTINCT FROM OLD.scope_description
  OR NEW.exclusions       IS DISTINCT FROM OLD.exclusions
  OR NEW.assumptions      IS DISTINCT FROM OLD.assumptions
  OR NEW.valid_until      IS DISTINCT FROM OLD.valid_until
  OR NEW.terms_version    IS DISTINCT FROM OLD.terms_version
  OR NEW.frozen_at        IS DISTINCT FROM OLD.frozen_at
  THEN
    RAISE EXCEPTION
      'estimate_version % is frozen and cannot be modified; issue a new version instead',
      OLD.id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  RETURN NEW;
END;
$$;

--> statement-breakpoint
CREATE TRIGGER estimate_versions_immutable_when_frozen
BEFORE UPDATE ON "estimate_versions"
FOR EACH ROW EXECUTE FUNCTION enforce_frozen_estimate_version();

--> statement-breakpoint
-- Line items of a frozen version are frozen with it.
CREATE OR REPLACE FUNCTION enforce_frozen_line_items()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_frozen timestamptz;
BEGIN
  SELECT frozen_at INTO v_frozen
    FROM estimate_versions
   WHERE id = COALESCE(NEW.estimate_version_id, OLD.estimate_version_id);

  IF v_frozen IS NOT NULL THEN
    RAISE EXCEPTION
      'line items of a frozen estimate version cannot be changed; issue a new version instead'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

--> statement-breakpoint
CREATE TRIGGER estimate_line_items_immutable_when_frozen
BEFORE INSERT OR UPDATE OR DELETE ON "estimate_line_items"
FOR EACH ROW EXECUTE FUNCTION enforce_frozen_line_items();

--> statement-breakpoint
-- ===================================================================
-- A4 — an invoice may not exceed the approved project total
-- ===================================================================
CREATE OR REPLACE FUNCTION enforce_invoice_within_approved()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_approved integer;
BEGIN
  SELECT aggregate_price_cents INTO v_approved
    FROM projects WHERE id = NEW.project_id;

  IF NEW.total_cents > COALESCE(v_approved, 0) THEN
    RAISE EXCEPTION
      'invoice total % exceeds the approved project total %; raise an approved change order first',
      NEW.total_cents, COALESCE(v_approved, 0)
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  RETURN NEW;
END;
$$;

--> statement-breakpoint
-- Draft invoices are exempt so a draft can be built up before approval lands.
CREATE TRIGGER invoices_within_approved
BEFORE INSERT OR UPDATE ON "invoices"
FOR EACH ROW
WHEN (NEW.status <> 'draft')
EXECUTE FUNCTION enforce_invoice_within_approved();

--> statement-breakpoint
-- ===================================================================
-- The activity log is append-only
-- ===================================================================
CREATE OR REPLACE FUNCTION enforce_append_only()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;

--> statement-breakpoint
CREATE TRIGGER activity_log_append_only
BEFORE UPDATE OR DELETE ON "activity_log"
FOR EACH ROW EXECUTE FUNCTION enforce_append_only();

--> statement-breakpoint
REVOKE UPDATE, DELETE ON "activity_log" FROM PUBLIC;

--> statement-breakpoint
-- Screenings are append-only too: latest row wins, history survives (docs/02).
CREATE TRIGGER project_screenings_append_only
BEFORE UPDATE OR DELETE ON "project_screenings"
FOR EACH ROW EXECUTE FUNCTION enforce_append_only();

--> statement-breakpoint
-- ===================================================================
-- ADR-8 — RLS on by default, deny-by-default
--
-- No permissive policies at launch. The server connects with a privileged role
-- from code paths that have already authorized; the anonymous key reads nothing.
-- When a customer portal arrives, policies are added rather than a security
-- model being invented under pressure.
-- ===================================================================
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "leads" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "lead_photos" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "properties" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "projects" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "project_screenings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "estimates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "estimate_versions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "estimate_line_items" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "estimate_access_tokens" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "approvals" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "change_orders" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "jobs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "job_photos" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "photo_permissions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "referral_partners" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "activity_log" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "email_log" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "consents" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "rate_limits" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "launch_checklist_items" ENABLE ROW LEVEL SECURITY;

--> statement-breakpoint
-- ===================================================================
-- Launch checklist (docs/03 §6) — the public estimate form stays disabled
-- until every item here is complete.
-- ===================================================================
INSERT INTO "launch_checklist_items" (key, label, sort) VALUES
  ('entity_formed',        'Business entity formed and registered', 10),
  ('city_licenses',        'City business license(s) obtained for home city and service cities', 20),
  ('ein_and_bank',         'EIN obtained and business bank account open', 30),
  ('insurance_bound',      'General liability insurance bound, certificate on file', 40),
  ('cslb_posture',         'CSLB posture confirmed in writing; disclosure wording verified against §7027.2', 50),
  ('lead_paint_decision',  'Decision recorded on EPA RRP / CDPH applicability for pre-1978 work', 60),
  ('counsel_templates',    'Estimate, authorization, cancellation and change-order templates reviewed by counsel', 70),
  ('legal_pages',          'Privacy policy and terms published and versioned in code', 80),
  ('service_area',         'Service-area ZIP allowlist and travel policy configured and confirmed', 90),
  ('email_authenticated',  'Transactional email domain authenticated (SPF, DKIM, DMARC)', 100),
  ('stripe_activated',     'Stripe account activated and verified', 110),
  ('brand_placeholders',   'Brand placeholders replaced (legal name, domain, phone, email, home base)', 120)
ON CONFLICT (key) DO NOTHING;
