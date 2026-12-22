# Security and Privacy Checklist

This system holds home addresses, access notes, occupancy status, and interior photographs of
properties — including homes that are empty and whose vacancy is recorded. That combination is more
sensitive than the transaction value suggests, and the controls are sized to the data, not the
revenue.

## Authentication and authorization

- [ ] Supabase Auth, single admin account at launch, **MFA required**
- [ ] No customer accounts — tokenized links only (ADR-3)
- [ ] Every server action begins with `withAdmin()` or `withValidToken()`; authorization is never
      inferred from rendered UI
- [ ] Admin session cookies: `httpOnly`, `secure`, `sameSite=lax`, short idle timeout
- [ ] RLS enabled on every table with no permissive policies (ADR-8); anon key reads nothing
- [ ] Service-role key used only in server-side code paths that have already authorized; never in a
      client bundle
- [ ] CI check fails the build if `SUPABASE_SERVICE_ROLE_KEY` appears in any client-reachable module

## Tokenized customer links

- [ ] Cryptographically random, ≥256 bits of entropy
- [ ] **Hashed at rest** — the database never stores a usable token
- [ ] Scoped to one estimate version; expire with the estimate; revoked on re-send
- [ ] Single-purpose: an estimate token cannot read an invoice
- [ ] Rate-limited per token; view count, first view, and last IP recorded
- [ ] `noindex` headers and `robots.txt` exclusion on `/e/*` and `/i/*`
- [ ] No sensitive data in the URL beyond the token itself

## File upload (ADR-9)

- [ ] Browser → scoped signed URL → **private** bucket; files never pass through the app
- [ ] Server-side **magic-byte** validation; client content-type is never trusted
- [ ] Size cap enforced at the signing step, not just in the browser
- [ ] Images re-encoded with **EXIF stripped** — GPS coordinates of a customer's home must never
      persist
- [ ] Thumbnails generated server-side
- [ ] SHA-256 recorded per file
- [ ] Reads only via short-lived signed URLs (minutes, not hours)
- [ ] Public gallery serves separate, explicitly-permissioned derivatives from a different path —
      a private original can never be exposed by guessing a URL

## Input validation

- [ ] Zod schema at every boundary; the server parse is authoritative
- [ ] Parameterized queries throughout (Drizzle); no string-built SQL
- [ ] Output encoding by default; no `dangerouslySetInnerHTML` on user content
- [ ] Strict CSP, `frame-ancestors 'none'`, HSTS, `X-Content-Type-Options: nosniff`
- [ ] Server actions are CSRF-protected by framework defaults; webhooks verify signatures

## Public form abuse

- [ ] Cloudflare Turnstile (cookieless, no consent banner)
- [ ] Honeypot field + minimum time-to-submit
- [ ] Rate limits per IP and per email in Postgres
- [ ] Upload signing requires a prior valid form session — not an open endpoint
- [ ] Submission IP and user agent retained for a bounded window, then purged

## Secrets

- [ ] All secrets in environment variables; `.env.example` committed with no values
- [ ] Separate credentials per environment (ADR: local / preview / production)
- [ ] Secret scanning in CI and on push
- [ ] Stripe webhook signature verified; webhook handler idempotent by event id
- [ ] No secrets in logs, error messages, or Sentry payloads — PII scrubbing configured

## Privacy

- [ ] Privacy policy and terms **versioned in code**; the version is recorded on every consent
- [ ] Consent captured with timestamp and policy version (`consents` table)
- [ ] Data minimization — budget range optional, no SSN, no DOB, no card data ever
- [ ] Photo use requires an explicit, revocable, recorded permission (`photo_permissions`)
- [ ] Access and deletion request flow; soft delete with activity log retained de-identified
- [ ] Retention policy: lost leads and their photos purged on a schedule; completed project records
      retained for the applicable statutory period — confirm with counsel and record the decision
- [ ] Subprocessor list maintained (Supabase, Vercel, Resend, Stripe, Cloudflare, Sentry)
- [ ] No customer data in analytics; cookieless analytics only

## Compliance-as-code

- [ ] CI lint rule failing the build on forbidden phrases outside `config/compliance.ts`:
      `licensed and insured`, `licensed contractor`, `certified`, `inspection`, `we fix anything`,
      `guaranteed`, `increase your sale price`
- [ ] Disclosure block is a layout component, not editable content (C8)
- [ ] Ceiling guard enforced in the server action **and** as a DB check constraint (C3)
- [ ] Launch checklist gate blocks the public form until insurance is bound (`docs/03` §6)

## Operational

- [ ] Nightly logical backup to storage **independent of the database vendor**; restore tested
      quarterly, result recorded
- [ ] Sentry with PII scrubbing; uptime monitoring with alerting to the owner's phone
- [ ] Dependency updates via Dependabot; `npm audit` in CI
- [ ] Activity log append-only — UPDATE and DELETE revoked at the role level
- [ ] A written incident response note: who to contact, how to revoke tokens and rotate keys,
      what to tell affected customers. One page is enough; having none is the problem.

## Threats explicitly accepted for now

Stated so they are decisions rather than oversights:

- **Single admin account** — no separation of duties. Acceptable at one operator; revisit at the
  first hire (which is also the licensing trigger, C7).
- **No field-level encryption on access notes.** Protected by RLS, transport encryption, and
  at-rest encryption from the provider. Worth revisiting if the business ever stores lockbox codes,
  which it should avoid storing at all.
- **Email as the approval channel.** An attacker with mailbox access could approve an estimate.
  Mitigated by expiry, scoping, and the full evidence record making disputes resolvable. The
  alternative — forcing accounts — costs more conversion than it buys security at this value.
