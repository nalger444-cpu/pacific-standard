# Pacific Standard — Platform Repository

Pre-sale property touch-up and listing-preparation service, South Orange County, CA.

**Status:** Planning. No application code yet, by design. This repository currently holds the
architecture, data model, compliance mapping, and build roadmap. Code begins once the blocking
decisions in `docs/00-open-decisions.md` are answered.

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

## The one-paragraph version

A single Next.js application on Postgres that turns an inbound inquiry into a screened,
priced, approved, scheduled, documented, and paid job. The distinguishing design constraint
is not technical: California's unlicensed minor-work exemption caps an entire project at
under $1,000 including materials, forbids permit work, and forbids employing anyone. That
ceiling is enforced in the estimate builder, which makes the estimate builder a compliance
control surface rather than a pricing form. See `docs/03-compliance-to-product.md`.

## Not legal advice

Every statutory reference in these documents is a planning input that must be verified with
CSLB, a California-licensed attorney, an insurance broker, and a tax professional before the
business advertises or accepts work. Sources are cited inline so each claim can be rechecked.
