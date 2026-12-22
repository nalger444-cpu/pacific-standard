# Data Model

Postgres. All identifiers `uuid` (v7 where ordering helps). All timestamps `timestamptz`. All money
`integer` cents in `*_cents` columns (ADR-7). Every table has `created_at`; mutable tables have
`updated_at`.

## Entity relationships

```
customers ──< properties ──< projects ──┬─< estimates ──< estimate_versions ──< estimate_line_items
                                        │        └──< approvals
                                        ├─< project_screenings   (append-only)
                                        ├─< change_orders
                                        ├─< jobs (visits) ──< job_photos
                                        └─< invoices ──< payments

leads ──> (converts to) customers + properties + projects
referral_partners ──< projects        (attribution)
activity_log, email_log, consents     (cross-cutting, append-only)
```

The change from the blueprint: **`projects` sits between properties and everything downstream**, and
a project has *many* jobs, because a punch list can span an initial visit and a follow-up. See ADR-2.

---

## Enumerations

Postgres enums, since these values are closed sets with legal meaning.

```sql
lead_status        : new | reviewing | needs_information | out_of_area
                   | estimate_sent | won | lost | spam
project_status     : intake | screening | estimating | awaiting_approval | approved
                   | scheduled | in_progress | completed | canceled | referred_out
estimate_status    : draft | sent | viewed | approved | declined | expired | superseded
job_status         : scheduled | in_progress | awaiting_customer | completed
                   | canceled | no_access
invoice_status     : draft | sent | paid | partially_paid | overdue | void | refunded
customer_type      : homeowner | agent | property_manager | investor | other
lead_source        : website | agent_referral | phone | repeat_customer | partner | other
exemption_basis    : minor_work_under_threshold | licensed | referred_out | not_applicable
permit_required    : no | yes | unknown
lead_paint_posture : not_applicable_post_1978 | under_minor_threshold
                   | rrp_required_referred | unknown
```

---

## Tables

### `leads` — unqualified inbound inquiry

Kept separate from `customers` deliberately: most inquiries never become customers, and mixing them
pollutes customer records and metrics.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `name`, `email`, `phone` | text | email and phone both nullable but a check requires at least one |
| `customer_type` | customer_type | |
| `raw_address` | text | as typed |
| `postal_code` | text | drives service-area check |
| `in_service_area` | boolean | computed at submit from ZIP allowlist |
| `year_built` | integer | nullable; `null` treated as pre-1978 (L2) |
| `requested_services` | text[] | |
| `description` | text | |
| `deadline` | date | **the inbox sort key** — this business is deadline-driven |
| `preferred_contact_method` | text | |
| `property_occupied` | text | occupied / vacant / unsure |
| `paint_available` | text | yes / no / unsure |
| `access_notes` | text | |
| `status` | lead_status | default `new` |
| `source` | lead_source | |
| `referral_partner_id` | uuid fk null | |
| `consent_at` | timestamptz | |
| `privacy_policy_version` | text | |
| `submission_ip`, `user_agent` | text | spam forensics, retention-limited |
| `converted_project_id` | uuid fk null | |

### `lead_photos`

`id`, `lead_id`, `storage_key`, `thumb_key`, `original_filename`, `content_type` (server-detected,
not client-supplied), `byte_size`, `width`, `height`, `checksum_sha256`, `exif_stripped_at`,
`uploaded_at`. No public flag — these are never public (ADR-9).

### `customers`

`id`, `name`, `email`, `phone`, `customer_type`, `company`, `notes`, `created_at`, `updated_at`,
`deleted_at` (soft delete for CCPA-style requests).

### `properties`

| Column | Type | Notes |
|---|---|---|
| `customer_id` | uuid fk | |
| `address_line_1`, `address_line_2`, `city`, `state`, `postal_code` | text | |
| `year_built` | integer null | |
| `built_pre_1978` | boolean **generated** | `year_built IS NULL OR year_built < 1978` — derived, never entered (L1) |
| `access_notes` | text | |
| `occupancy` | text | |

### `projects` — the unit California regulates

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `property_id`, `customer_id` | uuid fk | |
| `originating_lead_id` | uuid fk null | |
| `reference` | text unique | human-readable, e.g. `PS-2027-0041` |
| `title` | text | "Pre-listing punch list — 12 Harbor View" |
| `status` | project_status | |
| `deadline` | date | listing deadline |
| `aggregate_price_cents` | integer | **running total of everything** (C2) |
| `exemption_basis` | exemption_basis | (C6) |
| `ceiling_override_reason` | text null | set only when a guard is overridden; presence is auditable |
| `referral_partner_id` | uuid fk null | attribution |
| `referred_out_to` | text null | populated when `status = referred_out` (D4) |
| `referred_out_reason` | text null | |
| `outcome_notes` | text | |

**Invariant C2** is enforced by a trigger recomputing `aggregate_price_cents` from the approved
estimate version plus approved change orders, plus a check constraint:

```sql
-- blocks crossing the ceiling at the database level, not only in app code
ALTER TABLE projects ADD CONSTRAINT project_ceiling_guard CHECK (
  aggregate_price_cents < 99900
  OR exemption_basis <> 'minor_work_under_threshold'
  OR ceiling_override_reason IS NOT NULL
);
```

Belt and braces: the server action blocks first with a clear message; the constraint exists so a
future script, migration, or careless query cannot quietly create an illegal project.

### `project_screenings` — append-only, latest wins

Separate table rather than columns on `projects` because scope changes mid-project are exactly when
re-screening matters, and history must survive.

`id`, `project_id`, `screened_at`, `screened_by`, `permit_required` (C5), `lead_paint_posture` (L4),
`observed_conditions` text[] (D1), `disturbed_area_by_room` jsonb (L3), `involves_sanding` boolean (L5),
`renovate_right_ack_at` timestamptz null (L6), `notes`, `passes` boolean generated from the rules.

### `estimates` / `estimate_versions` / `estimate_line_items`

`estimates` holds identity and current pointer: `id`, `project_id`, `number` (unique), `status`,
`current_version_id`, `sent_at`, `viewed_at`, `decided_at`.

`estimate_versions` holds frozen priced content: `id`, `estimate_id`, `version_no`,
`labor_cents`, `materials_cents`, `travel_fee_cents`, `discount_cents`, `tax_cents`, `total_cents`,
`scope_description`, `exclusions` text[] (A3), `assumptions`, `valid_until`, `terms_version`,
`frozen_at`, `pdf_storage_key`.

```sql
-- a version that has been sent can never be edited (A1 / ADR-10)
ALTER TABLE estimate_versions ADD CONSTRAINT frozen_versions_immutable
  CHECK (frozen_at IS NULL OR total_cents IS NOT NULL);
-- enforced fully by a BEFORE UPDATE trigger that raises if frozen_at IS NOT NULL
```

`estimate_line_items`: `estimate_version_id`, `sort`, `description`, `room_label` (L3),
`quantity`, `unit_price_cents`, `total_cents`, `kind` (labor | material | travel | add_on),
`disturbed_area_sqft` numeric null (L3), `involves_sanding` boolean (L5).

### `approvals` — the evidence record (A2)

`id`, `estimate_version_id`, `project_id`, `approved_at`, `approver_name`, `approver_email`,
`ip_address` (inet), `user_agent`, `terms_version`, `scope_snapshot` text, `pdf_storage_key`,
`token_id`, `decision` (approved | declined), `decline_reason`.

### `estimate_access_tokens` (ADR-3)

`id`, `estimate_version_id`, `token_hash` (never the token itself), `expires_at`, `revoked_at`,
`first_viewed_at`, `view_count`, `last_ip`.

### `change_orders` (A4)

`id`, `project_id`, `number`, `description`, `amount_cents`, `status` (draft | sent | approved | declined),
`approved_at`, `approval_id`. Counts toward `aggregate_price_cents` — a change order is the most
likely way a project silently crosses the ceiling, which is precisely why it is modeled rather than
tracked in notes.

### `jobs` — a scheduled visit

`id`, `project_id`, `visit_no`, `scheduled_start`, `scheduled_end`, `arrived_at`, `departed_at`,
`status`, `approved_scope_snapshot`, `completion_notes`, `customer_signoff_at`,
`customer_signoff_name`, `google_calendar_event_id` (ADR-4), `assigned_user_id` **nullable, present but unused
while unlicensed** (C7).

### `users` — admin accounts

`id`, `email`, `role` (owner | staff), `created_at`, `disabled_at`. Ships with exactly one `owner`
row. The `role` column and `jobs.assigned_user_id` are deliberate **seams**: they exist from Phase 0
so that adding staff after licensure is an additive change, not a migration touching every table.
No UI reads them while `staffAccountsEnabled` is false.

### `job_photos`

`id`, `job_id`, `phase` (before | during | after), `storage_key`, `thumb_key`, `caption`,
`checksum_sha256`, `exif_stripped_at`, `taken_at`, `public_use_permission_id` null.

### `photo_permissions`

`id`, `customer_id`, `project_id`, `granted_at`, `revoked_at`, `scope`, `artifact_storage_key`
(the signed permission document). A photo may appear in the public gallery only via a live
permission. Revocation removes it from the gallery.

### `invoices` / `payments`

`invoices`: `id`, `project_id`, `number`, `subtotal_cents`, `materials_cents`, `tax_cents`,
`total_cents`, `status`, `stripe_invoice_id`, `hosted_url`, `issued_at`, `due_at`, `paid_at`.

```sql
-- you cannot invoice more than was approved (A4)
CHECK (total_cents <= approved_total_cents)   -- enforced by trigger against project aggregate
```

`payments`: `id`, `invoice_id`, `amount_cents`, `method`, `stripe_payment_intent_id`,
`received_at`, `fee_cents`. Fees recorded so unit economics are real, not estimated.

### `referral_partners`

`id`, `name`, `company`, `email`, `phone`, `role`, `brokerage`, `notes`, `status`, `created_at`.
Deliberately **no commission or payout fields** — see `docs/03` §5.

### `activity_log` — append-only

`id`, `actor_id`, `actor_kind` (admin | customer_token | system), `entity_type`, `entity_id`,
`action`, `from_status`, `to_status`, `metadata` jsonb, `occurred_at`. Written **in the same
transaction** as the state change it describes. No updates, no deletes; revoke UPDATE/DELETE at the
role level.

### `email_log`

`id`, `to_email`, `template`, `entity_type`, `entity_id`, `provider_message_id`, `status`,
`attempts`, `last_error`, `sent_at`. The seam where a queue slots in later.

### `consents`

`id`, `subject_email`, `kind` (contact | marketing | photo_use), `granted_at`, `revoked_at`,
`policy_version`, `evidence` jsonb. Separate from `leads` so consent survives lead deletion and is
independently auditable.

### `rate_limits`

`key`, `window_start`, `count`. Postgres-backed, no Redis.

### `launch_checklist_items`

`key`, `label`, `completed_at`, `completed_note`. Drives the hard gate in `docs/03` §6.

---

## State machines

Transitions are declared once in `lib/domain/transitions.ts` and applied through a single
`transition()` helper that validates legality, writes the entity, and appends to `activity_log`
inside one transaction. Illegal transitions throw.

```
project:  intake → screening → estimating → awaiting_approval → approved
                                                              → scheduled → in_progress → completed
          any → canceled            screening → referred_out
          completed → (terminal)    canceled  → (terminal)

estimate: draft → sent → viewed → {approved | declined | expired}
          sent|viewed → superseded          (new version issued)
          approved → (terminal, see change_orders for additions)

job:      scheduled → in_progress → {completed | awaiting_customer}
          scheduled → {canceled | no_access}
          awaiting_customer → in_progress → completed

invoice:  draft → sent → {paid | partially_paid | overdue | void}
          partially_paid → paid       paid → refunded
```

### Gated transitions

These preconditions are the compliance requirements from `docs/03`, expressed as code:

| Transition | Precondition |
|---|---|
| `estimate: draft → sent` | latest screening passes; `permit_required = 'no'`; pre-1978 ⇒ `lead_paint_posture` set; aggregate under ceiling or override recorded |
| `project: approved → scheduled` | an approval row exists referencing a sent version; insurance bound; pre-1978 ⇒ `renovate_right_ack_at` set |
| `job: scheduled → in_progress` | at least one `before` photo exists (D3) |
| `job: * → completed` | at least one `after` photo and completion notes exist |
| `invoice: draft → sent` | job completed; total ≤ project aggregate |

A precondition that cannot be met is surfaced in the UI as the specific missing item with a link to
fix it — never as a disabled button with no explanation.

---

## Indexing and reporting

Indexes that matter from day one:

```sql
CREATE INDEX ON leads (status, deadline NULLS LAST);          -- the inbox
CREATE INDEX ON projects (status, deadline NULLS LAST);
CREATE INDEX ON jobs (scheduled_start);                        -- the schedule
CREATE INDEX ON invoices (status, due_at) WHERE status IN ('sent','overdue');
CREATE INDEX ON activity_log (entity_type, entity_id, occurred_at DESC);
CREATE INDEX ON properties (postal_code);
```

The metrics in blueprint §15 are all derivable from this schema without a warehouse: lead source,
time to first response (`leads.created_at` → first `activity_log` contact action), estimate
conversion, average ticket, revenue per labor hour (`jobs.arrived_at`/`departed_at` vs
`invoices.total_cents`), materials and travel per job (line-item `kind`), gross margin
(`payments.fee_cents` included), callback rate (projects with `visit_no > 1` and no change order),
repeat-agent rate, days inquiry→completion. Phase 3 ships these as SQL views, not a BI tool.
