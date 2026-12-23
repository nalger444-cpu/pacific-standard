# Implementation Roadmap

Two clocks run in parallel and the second one is the real constraint:

- **Build clock** — engineering work, which I do.
- **Business clock** — entity formation, insurance binding, CSLB verification, counsel review,
  domain and trademark clearance, Google Business Profile. **None of this is blocked by code, and
  code cannot launch without it.** Start it this week.

Build estimates below are working sessions of focused effort, not calendar weeks. A phase's exit
criteria are binding: a phase is not done until every box is checked.

---

## Phase 0 — Foundations

*Build: ~3–4 sessions. Blocked by: decisions 1–4 in `docs/00-open-decisions.md`.*

- Next.js 15 + TypeScript strict + Tailwind v4 + shadcn/ui initialized
- `config/brand.ts`, `config/compliance.ts`, `config/service-area.ts` with the real values
- Design system: tokens, type scale, spacing, color, and the eight base components
- Supabase project; three environments; Drizzle schema and first migration
- All enums, tables, check constraints, RLS deny-by-default, indexes from `docs/02`
- `lib/domain`: `Money`, `transition()`, compliance guards, all unit-tested
- CI: typecheck, lint, forbidden-phrase rule, secret scan, migration check
- Sentry, uptime monitoring, `.env.example`, README

**Exit criteria — all met 2026-12-23**
- [x] `transition()` rejects every illegal transition in `docs/02`, proven by tests. The suite walks
      the complete cross product of statuses for all five entities, and asserts the maps are
      exhaustive, self-transition-free, and free of duplicate edges. 135 tests pass.
- [x] Ceiling guard rejects an over-ceiling project in **both** the domain layer
      (`checkCeiling`, with the blueprint's own $989 case covered) and the database
      (`projects_ceiling_guard`, verified firing against live Postgres 16).
- [x] CI fails on a deliberately introduced "licensed and insured" string — verified by canary
      file: eslint exits 1 with the phrase present, 0 without. The rule is itself unit-tested with
      RuleTester, including near-misses that must not trip it.
- [x] The migration applies clean to an empty database and is idempotent on re-run; verified by a
      full drop-and-rebuild cycle producing an identical schema (274 columns, 64 constraints,
      7 triggers) and 19/19 guard checks passing both times. Production migrations are forward-only
      and expand-contract (`docs/09`), so "reversible" is deliberately not the bar — recoverability
      comes from tested backups, not from down-migrations.

**Also delivered, beyond the stated criteria**
- `lib/db/verify-guards.sql` — 19 executable assertions that the constraints, triggers and RLS
  actually fire, wired into CI so a guard that silently stops working fails the build.
- Schema-drift check: a schema change committed without its migration fails CI.
- `assertComplianceInvariants()` — an inconsistent compliance config (licensed with no licence
  number, staff enabled while unlicensed, ceiling above $1,000) throws at module load.

> The compliance guards are built in Phase 0, before any UI. They are the foundation, not a
> late-stage validation layer.

---

## Phase 1 — Public site and lead capture

*Build: ~5–7 sessions. Launch blocked by the business clock, not this phase.*

- Ten public pages per `docs/05`, statically rendered, mobile-first
- Four-step estimate form with ZIP gate, year-built capture, consent recording
- Direct-to-storage upload with progress, magic-byte validation, EXIF stripping, thumbnails
- Turnstile, honeypot, timing check, Postgres rate limiting
- Transactional email: customer confirmation, owner notification; `email_log`
- Privacy policy and terms, versioned
- Structured data, sitemap, robots, Search Console, Google Business Profile
- Accessibility pass: keyboard, focus, contrast, screen reader on the form
- Launch checklist gate wired to the form's availability

**Exit criteria**
- [ ] Lighthouse ≥95 performance and ≥95 accessibility on mobile for `/` and `/estimate`
- [ ] A real submission with four photos creates a lead, stores private files, strips EXIF
      (verified with `exiftool`), and sends both emails
- [ ] An out-of-area ZIP declines without creating a lead
- [ ] SPF, DKIM, DMARC pass; test sends land in inbox, not spam
- [ ] No forbidden phrase anywhere; disclosure renders site-wide
- [ ] Form is disabled until the launch checklist is complete

**Milestone: the site can take a real inquiry.** Do not advertise until the business clock has
cleared insurance and CSLB posture.

---

## Phase 2 — Owner admin, screening, estimates, scheduling

*Build: ~8–12 sessions. This is the heart of the system.*

- Admin auth with MFA; `withAdmin()` on every action
- Dashboard: deadline-sorted work, blocked-on-me, today's visits
- Lead inbox and detail with full-size photo review, status, notes
- Lead → customer + property + project conversion
- Screening form with all gates from `docs/03` (permit, lead paint, observed conditions)
- Estimate builder: line items by room, structured exclusions, **live ceiling headroom**,
  same-property lookback prompt, hard block with logged override
- Estimate versioning and freezing; PDF rendering and snapshot storage
- Tokenized customer estimate view; approve/decline with full evidence capture
- Change orders
- Project → scheduled visit; day/week schedule; Google Calendar write-through
- Job mobile view: before/during/after photos with mandatory gates, notes, signoff
- Activity log surfaced on every entity
- Email templates for every notification in blueprint §11

**Exit criteria**
- [ ] End-to-end on a staging database: lead → screening → estimate → emailed link → approval with
      evidence → scheduled visit → before photos → completion → after photos, with the activity log
      showing every transition
- [ ] An estimate cannot be sent with `permit_required != 'no'`
- [ ] A pre-1978 property cannot be scheduled without `renovate_right_ack_at`
- [ ] A job cannot start without a before photo or complete without an after photo
- [ ] A sent estimate version is provably immutable (update attempt raises)
- [ ] An expired or revoked token returns a clean, non-leaking error
- [ ] Owner completes a full job from a phone without touching a laptop

**Milestone: the business runs on the system.** Run ten real jobs here. Invoice by hand. Record
actual labor time, materials, travel, and callbacks — this is the data that fixes the pricing in
blueprint §4, which is currently hypothesis.

*Also in Phase 2, on the business clock: begin A2P 10DLC registration (ADR-5), and begin the C-33
license path if that decision is yes (`docs/03` §1).*

---

## Phase 3 — Payments, reviews, reporting

*Build: ~5–7 sessions. Gate: ten completed jobs with recorded unit economics.*

- Stripe: hosted invoices and payment links, signature-verified idempotent webhooks
- Invoice generation from approved scope, with the `total ≤ approved` constraint enforced
- Payment status sync; **processing fees recorded** so margin is real
- Automated reminders: unviewed estimate, expiring estimate, appointment, overdue invoice
- Review request workflow (post-completion, consent-aware)
- Referral partner records and attribution reporting — **no commission features**
- SQL views for every metric in blueprint §15
- SMS notifications, if 10DLC registration has cleared
- Customer self-scheduling as "propose three windows" (ADR-4)

**Exit criteria**
- [ ] A test invoice is paid end to end; webhook is idempotent under replay
- [ ] Invoice cannot exceed approved project total
- [ ] Reporting views reconcile against hand-tallied figures from the first ten jobs
- [ ] No card data touches the application at any point

---

## Phase 4 — Expansion

*Unlocked by evidence, not by schedule.*

Each item has a precondition that is not "we got to Phase 4":

| Feature | Precondition |
|---|---|
| Staff accounts, job assignment | **C-33 license obtained** — employing anyone voids the exemption (C7) |
| Raised or removed project ceiling | License obtained; `config/compliance.ts` flipped |
| Agent referral dashboard | ≥5 agents with ≥3 repeat projects each |
| Customer portal | Evidence that tokenized links are insufficient. Collect it before building. |
| Partner/vendor directory | Written agreements in place, counsel reviewed |
| Multi-service coordination | Licensing, insurance, and contract structure resolved |
| Referral compensation | Real-estate and licensing rules checked and documented |

---

## Sequencing summary

```
Business clock  ├─ entity, EIN, bank ─┬─ insurance bound ─┬─ counsel review ─── LAUNCH GATE
(start now)     └─ CSLB verify ───────┘  └─ domain/TM ────┘        │
                                                    10DLC ─────────┼──→ (Phase 3 SMS)
                                                    C-33 path ─────┼──→ (Phase 4 staff)
                                                                   │
Build clock     ├─ Phase 0 ─┬─ Phase 1 ─┬─────────────────────────┤
                            └───────────┴─ Phase 2 ─┬─ 10 real jobs ─┬─ Phase 3 ─── Phase 4
                                                     └ pricing fixed ─┘
```

The honest read: **engineering is not the critical path.** Phases 0–2 can be complete well before
insurance, licensing posture, and counsel review are settled. Start the business clock today.
