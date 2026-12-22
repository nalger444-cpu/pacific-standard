# Architecture

## Principle

One deployable application, one database, one vendor bill where possible. A solo-operated local
service business cannot carry the maintenance cost of a distributed system, and nothing about this
workload justifies one. The architecture optimizes for *a single person (or their AI engineer)
being able to safely change anything in an afternoon*.

## Recommended stack

| Layer | Choice | Why this over the alternative |
|---|---|---|
| Framework | **Next.js 15, App Router, TypeScript strict** | Marketing site needs static rendering for local SEO; admin needs an authed app. One framework does both, one deploy, shared types end to end. |
| UI | **Tailwind CSS v4 + shadcn/ui** | shadcn components are copied into the repo, not installed — no upstream breakage, full control of the design system, Radix accessibility for free. |
| Database | **PostgreSQL (Supabase)** | Relational data with real invariants (money, state machines, audit). Supabase bundles Postgres + Auth + private Storage, replacing three vendors with one. It is plain Postgres underneath, so leaving is a `pg_dump`. |
| ORM | **Drizzle + drizzle-kit** | SQL-first, generates readable migrations you can review before they run, thin runtime. Prisma's generated client and migration opacity are a poor fit for a schema with hand-written check constraints. |
| Auth | **Supabase Auth**, admin only at launch, MFA required | Customers never get accounts (see ADR-3). One admin user does not justify Clerk's cost or a second vendor. |
| File storage | **Supabase Storage, private bucket, signed URLs** | Customer property photos must never be public objects. |
| Email | **Resend + React Email** | Templates as typed components, reviewable in PRs. Postmark is the upgrade path if transactional deliverability disappoints. |
| Payments | **Stripe hosted invoices / payment links only** | No card data touches our system — PCI SAQ-A. We never build a checkout. |
| Hosting | **Vercel Pro** | See ADR-6 on the Hobby plan. |
| Validation | **Zod**, one schema per boundary | Same schema validates the client form and the server action. |
| Spam | **Cloudflare Turnstile + Postgres rate limiting + honeypot + timing check** | Turnstile is privacy-preserving and needs no cookie banner. Postgres-backed limiting avoids adding Redis for a form that sees single-digit daily submissions. |
| Errors | **Sentry** (free tier) | |
| Analytics | **Vercel Web Analytics or Plausible** | Cookieless, so no consent banner. Google Search Console separately — non-negotiable for local SEO. |
| Scheduling | **Internal views + Google Calendar write-through** | See ADR-4. |

### Deliberately not in the stack

- **No Redis / queue.** Email sends happen in-request with a retry row in Postgres. At this volume a
  queue is complexity without benefit.
- **No separate API service.** Server actions and route handlers in the same app.
- **No CMS.** Marketing copy lives in the repo as typed content modules. One operator, infrequent
  changes, and copy is legally sensitive enough that it belongs under code review.
- **No SMS at launch.** See ADR-5.
- **No microservices, no monorepo, no GraphQL.**

---

## Application structure

```
app/
  (marketing)/                  # public, statically rendered
    page.tsx                    # home
    services/ pricing/ for-realtors/ before-after/
    service-area/ about/ faq/ contact/
    estimate/                   # multi-step request form
    legal/{privacy,terms}/
  (customer)/
    e/[token]/                  # tokenized estimate view + approve  (no login)
    i/[token]/                  # tokenized invoice view
  (admin)/admin/
    page.tsx                    # today: deadlines, new leads, unpaid
    leads/ projects/ estimates/ jobs/ invoices/
    partners/ settings/ launch-checklist/
  api/
    stripe/webhook/             # signature-verified
    uploads/sign/               # issues scoped signed upload URLs
    cron/{reminders,expiry}/
lib/
  db/{schema,migrations,queries}/
  domain/                       # state machines, money, compliance guards
  auth/                         # withAdmin(), session helpers
  email/                        # React Email templates + send log
  storage/                      # signed URLs, EXIF stripping, thumbnails
config/
  brand.ts                      # every brand string — see ADR-1
  compliance.ts                 # the flag from docs/03
  service-area.ts               # ZIP allowlist + travel tiers
content/                        # marketing copy as typed modules
```

### Request path for a mutation

```
Client form
  → Zod parse (client, for UX)
  → Server Action
      → withAdmin() | withValidToken()   authorization, server-side, always
      → Zod parse (server, authoritative)
      → domain guard  (ceiling, screening, state transition legality)
      → db.transaction:
            write entity
            write activity_log row
      → side effects (email enqueue)
  → revalidatePath
```

Authorization is never inferred from the UI. Every server action begins with a guard that throws.

---

## Architecture decision records

### ADR-1 — Brand strings are configuration, not literals

**Context.** "Pacific Standard" has not been cleared for trademark, the domain is unconfirmed, and
the name is a common English phrase with existing users in other classes.

**Decision.** Every user-visible brand string — legal name, trade name, tagline, domain, email,
phone, disclosure line — lives in `config/brand.ts`. A CI lint rule fails the build if a brand
literal appears in a component.

**Consequence.** A forced rename is a one-file change, not a find-and-replace across the codebase.
Given that the name is uncleared, this is cheap insurance.

### ADR-2 — `projects` is a first-class entity

**Context.** The blueprint models Lead → Estimate → Job → Invoice. California counts the *project*,
and a project may span multiple visits.

**Decision.** Insert `projects` between Property and Estimate. Estimates, visits (jobs), change
orders, and invoices all belong to a project. The project holds the running aggregate price.

**Consequence.** One extra join. In exchange there is a single place to enforce the $1,000 ceiling
and a correct model of "the same punch list across two visits." Retrofitting this later would mean
migrating every downstream table. See `docs/03-compliance-to-product.md` §1.

### ADR-3 — Customers approve estimates via expiring signed links, not accounts

**Context.** The blueprint lists a customer portal in Phase 4. Approval is needed in Phase 2.

**Decision.** Estimates and invoices are viewed at `/e/[token]` and `/i/[token]` using single-purpose,
expiring, revocable tokens delivered by email. No customer account, no password.

**Consequence.** Higher approval conversion — an agent on a phone between showings will not create
an account. No customer credential surface to protect. Tokens are hashed at rest, scoped to one
estimate version, expire with the estimate, and are revoked on re-send. If a real portal is ever
justified, it is additive.

### ADR-4 — Buy scheduling, don't build it

**Context.** The blueprint asks for a calendar view in Phase 2.

**Decision.** Phase 2 ships a read-only day/week list driven by `jobs.scheduled_start`, plus
write-through to the owner's Google Calendar. Customer-facing self-booking is deferred and, when
it arrives, is **"propose three windows, customer picks one"** — never open booking.

**Consequence.** Weeks of calendar engineering avoided. More importantly, open booking would violate
the blueprint's own rule that scope is reviewed before work is scheduled, and the screening gates in
`docs/03` make auto-confirmation unsafe.

### ADR-5 — SMS is deferred to Phase 3, and the reason is lead time

**Context.** Agents respond to texts, not email. SMS looks like an obvious launch feature.

**Decision.** Defer. US A2P 10DLC brand and campaign registration is required for application-to-person
messaging and takes real calendar time plus per-campaign fees. Starting that registration early is
worthwhile; shipping the feature at launch is not.

**Consequence.** Launch uses email plus the owner's own phone. Begin 10DLC registration during
Phase 2 so the capability exists when Phase 3 needs it. Verify current 10DLC timelines and fees with
the provider — they change.

### ADR-6 — Vercel Pro, not Hobby

**Context.** Hobby is free and tempting.

**Decision.** Pro. Vercel's Terms of Service state Hobby may be used "for your personal or
non-commercial use" only, and the fair-use guidelines state all commercial usage requires Pro or
Enterprise. A revenue-generating business site is commercial.

**Consequence.** A real monthly line item. The exact current Pro price is not confirmed from the
sources checked — verify on Vercel's pricing page; budget in `docs/10-cost-model.md` uses $20/seat/mo
as a placeholder. If this cost is unacceptable, Cloudflare Workers or a small VPS with Coolify are
legitimate alternatives, at the cost of operational work.

Sources: [Vercel ToS](https://vercel.com/terms) · [Vercel fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) · [Vercel plans](https://vercel.com/docs/plans)

### ADR-7 — Money is integer cents, everywhere

**Decision.** All monetary values are `integer` cents in a column named `*_cents`. No floats, no
decimals in application code. A `Money` type wraps arithmetic and formatting. Currency is fixed USD.

**Consequence.** The ceiling guard in `docs/03` compares integers. There is no rounding class of bug.

### ADR-8 — Row Level Security on by default, deny-by-default

**Context.** The admin app authorizes in the server layer. RLS could be seen as redundant.

**Decision.** RLS enabled on every table with no permissive policies at launch. The server connects
with a privileged role from code paths that have already authorized; the anonymous key can read
nothing.

**Consequence.** Defense in depth. A leaked anon key, or a future client-side query written in
haste, returns zero rows instead of a customer list. When a customer portal arrives, policies are
added rather than a security model being invented under pressure.

### ADR-9 — Uploads go browser → storage directly, then are sanitized server-side

**Decision.** The browser requests a scoped signed upload URL and uploads straight to the private
bucket. A server step then validates **magic bytes** (never the client-supplied content type),
re-encodes the image with **EXIF stripped**, generates thumbnails, and writes the row.

**Consequence.** Serverless body-size limits are irrelevant. Client-declared MIME types are never
trusted. GPS coordinates of a customer's home never persist. See `docs/07-security-privacy.md`.

### ADR-10 — Sent estimates are immutable; edits create versions

**Decision.** `estimates` holds identity; `estimate_versions` holds priced content. A sent version is
frozen. Approval references a specific version id and stores a rendered PDF snapshot.

**Consequence.** "What exactly did the customer approve?" always has a byte-exact answer. This is the
written-authorization evidence the business needs and the defense against scope disputes, which are
the primary operational risk in touch-up work.

---

## What I would revisit at scale

Honest limits of these choices, so they are not discovered as surprises:

- **Server actions** couple mutations to the Next.js app. If a mobile app or partner API is ever
  needed, extract route handlers first; the domain layer in `lib/domain` is already framework-free,
  which is why it lives there.
- **Supabase single-vendor risk.** Mitigated by it being plain Postgres and by nightly logical
  backups to independent storage (`docs/09`), not by multi-cloud.
- **In-request email** is fine at tens of messages per day and wrong at thousands. The `email_log`
  table with a retry column is the seam where a queue slots in.
- **No multi-tenancy.** If the model ever franchises or licenses to other markets, that is a schema
  migration. It is explicitly not built for now, per the blueprint's own warning against premature
  marketplace architecture.
