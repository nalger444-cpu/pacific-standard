# Pacific Standard — Platform Repository

Pre-sale property touch-up and listing-preparation service, South Orange County, CA.

**Status:** Phase 0 complete — foundations. The application scaffold, configuration layer, design
tokens, domain layer, database schema and guards, and CI are in place and verified. Public pages
and the admin console arrive in Phases 1 and 2 (`docs/08-roadmap.md`).

**Source brief:** `docs/reference/business-blueprint.md` (the uploaded blueprint, verbatim).
Where this repo's docs disagree with the blueprint, the docs win and the disagreement is stated
explicitly — see `docs/03-compliance-to-product.md`.

## Read in this order

| # | Document | What it settles |
|---|---|---|
| 00 | [Open decisions](docs/00-open-decisions.md) | What I need from you before writing code |
| 01 | [Architecture](docs/01-architecture.md) | Stack, rationale, app structure, ADRs |
| 02 | [Data model](docs/02-data-model.md) | Schema, enums, invariants, state machines |
| 03 | [Compliance → product](docs/03-compliance-to-product.md) | How CA law becomes code. **Read this one.** |
| 04 | [MVP scope](docs/04-mvp-scope.md) | In, out, and deferred |
| 05 | [Sitemap & content](docs/05-sitemap-and-content.md) | Page-by-page outline |
| 06 | [User journeys](docs/06-user-journeys.md) | Homeowner, agent, owner |
| 07 | [Security & privacy](docs/07-security-privacy.md) | Controls checklist |
| 08 | [Roadmap](docs/08-roadmap.md) | Phases, milestones, exit criteria |
| 09 | [Deployment & ops](docs/09-deployment-ops.md) | Environments, CI/CD, backups, runbook |
| 10 | [Cost model](docs/10-cost-model.md) | What this costs to run |
| — | [Brand direction](brand/brand-direction.md) | Pacific Standard identity system |

## Getting started

```bash
npm ci
cp .env.example .env.local      # then fill in DATABASE_URL at minimum
npm run db:migrate              # applies schema + guards to an empty database
npm run check                   # typecheck, lint, 135 unit tests
npm run dev
```

No Postgres handy? The helper script stands one up, applies migrations, and runs the 19 guard
assertions:

```bash
./scripts/dev-db.sh verify
```

Or verify against a database you already have (CI runs exactly this):

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f lib/db/verify-guards.sql
```

| Script | What it does |
|---|---|
| `npm run check` | typecheck + lint + tests — run before every commit |
| `npm run db:generate` | regenerate migrations after a schema change |
| `npm run db:migrate` | apply pending migrations |
| `npm run test:coverage` | domain-layer coverage, thresholds enforced |

## The one-paragraph version

A single Next.js application on Postgres that turns an inbound inquiry into a screened,
priced, approved, scheduled, documented, and paid job. The distinguishing design constraint
is not technical: California's unlicensed minor-work exemption caps an entire project at
under $1,000 including materials, forbids permit work, and forbids employing anyone. That
ceiling is enforced in the estimate builder, which makes the estimate builder a compliance
control surface rather than a pricing form. See `docs/03-compliance-to-product.md`.

## Where the compliance rules live in code

| Rule | Code |
|---|---|
| Legal posture, ceiling, thresholds | `config/compliance.ts` |
| Gate logic, structured failures | `lib/domain/gates.ts` |
| State machines | `lib/domain/transitions.ts` |
| Money as integer cents | `lib/domain/money.ts` |
| Check constraints, triggers, RLS | `lib/db/migrations/0001_guards.sql` |
| Proof the guards fire | `lib/db/verify-guards.sql` |
| Unsupported-claim lint rule | `eslint-rules/no-unsupported-claims.mjs` |
| Brand strings (ADR-1) | `config/brand.ts` |
| Service area + ZIP gate | `config/service-area.ts` |

## Not legal advice

Every statutory reference in these documents is a planning input that must be verified with
CSLB, a California-licensed attorney, an insurance broker, and a tax professional before the
business advertises or accepts work. Sources are cited inline so each claim can be rechecked.
