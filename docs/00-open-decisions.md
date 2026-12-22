# Open Decisions

Blueprint §18 lists twelve decisions. Reviewing it surfaced several more, and reordered their
urgency. Each has my recommendation so none of them stalls on a blank page.

Legend: **[CODE]** blocks engineering · **[LAUNCH]** blocks going live · **[LATER]** can wait

---

## Decided — 2026-12-22

| # | Decision | Answer |
|---|---|---|
| 1 | Licensing strategy | **Validate unlicensed 6–12 months, start the C-33 path now in parallel.** Ceiling guard ships as a hard block; `config/compliance.ts` relaxes it on licensure. |
| 2 | Stack and hosting | **Approved as recommended** — Next.js + Supabase + Drizzle + Resend + Stripe on Vercel Pro. ~$30–55/mo at launch, ~$75–95/mo steady state. |
| 3 | Helpers in first 6 months | **Unsure.** Build owner-only; leave schema seams (nullable assignee, role column) so staff is additive, not a migration. No staff *features* while unlicensed. |

Tier 1 is closed. **Phase 0 is unblocked.**

---

## Tier 1 — Answer before I write code

### 1. Licensing strategy **[CODE]** — ✅ DECIDED: validate, then license

Not "are you licensed" but **"is unlicensed operation the model or a validation window?"**

The unlicensed minor-work exemption caps a *project* at under $1,000 all-in, forbids permit work,
and forbids employing anyone. That ceiling is incompatible with the blueprint's own Stage 2 and
Stage 4 ambitions — you cannot hire, cannot exceed the ceiling, and must disclose you are unlicensed
in every advertisement. See `docs/03-compliance-to-product.md` §1.

**My recommendation:** operate unlicensed for a 6–12 month validation window **and start the C-33
(Painting and Decorating) license path in parallel now**, because the experience requirement is the
long pole and may be the binding constraint. Build the platform so licensure is a config flip.

**What changes in code:** how aggressively the ceiling guard blocks, whether staff scaffolding exists
at all, and the disclosure component's behavior.

### 2. Stack and hosting approval **[CODE]** — ✅ DECIDED: approved as recommended

`docs/01-architecture.md` recommends Next.js + Supabase + Drizzle + Resend + Stripe + Vercel Pro,
at roughly **$30–55/mo at launch, ~$75–95/mo steady state**, plus ~3.3% on card payments.

**My recommendation:** approve it. The one line worth questioning is Vercel Pro — Hobby is not
permitted for commercial use, and the near-zero alternative (Cloudflare Workers + Neon) trades
~$50/month for ongoing operational work. At a $500 average ticket, one job a year pays for the
managed path.

### 3. Owner-only at launch **[CODE]** — ✅ DECIDED: owner-only, with schema seams

**Decided:** owner-only at launch, with the possibility of a helper left open. Concretely this means
`jobs.assigned_user_id` and a `users.role` column exist in the Phase 0 schema as **nullable, unused
seams**, so adding staff later is an additive change rather than a migration touching every table.
No staff *features* — assignment UI, multi-user login, per-user permissions — ship while
`licenseStatus` is unlicensed, because employing anyone voids the exemption outright (C7).

Because the answer here was "unsure," the C-33 path in decision 1 matters more, not less: the day you
need a second pair of hands is the day the exemption stops being available to you.

---

## Tier 2 — Answer during Phase 1

### 4. Service area and travel policy **[LAUNCH]**

The blueprint lists ten cities and then warns against advertising coverage you have not validated.
The ZIP allowlist and the service-area page read the same config, so they cannot disagree — but the
list has to be real.

**My recommendation:** launch with a 12–15 minute drive radius from your home base — plausibly
Rancho Santa Margarita, Mission Viejo, Lake Forest, Ladera Ranch, Rancho Mission Viejo. Add
Laguna Niguel, San Clemente, Dana Point, Irvine, and Newport Beach only after travel economics are
measured. At a sub-$1,000 ticket, a 40-minute each-way drive destroys the margin — and the unit
economics template in blueprint §17 will show it.

**Needs from you:** home base ZIP, and your tolerance for drive time.

### 5. Domain **[LAUNCH]**

`pacificstandard.com` is probably taken; my container has no DNS so I could not check, and the
negative result I got is meaningless. Needs a registrar lookup.

**My recommendation:** a qualified `.com` over a bare `.co` — `pacificstandardprep.com` or
`pacificstandardhome.com`. Agents type `.com` from a card by reflex. Decide before printing anything.

### 6. Business contact details **[LAUNCH]**

**My recommendation:** a dedicated business number (not your personal mobile) and Google Workspace
email on the domain. A `gmail.com` address on agent-facing material costs credibility with exactly
the audience that matters most.

### 7. Package pricing and names **[LAUNCH]**

The blueprint's ranges are explicitly hypotheses, and the top package plus materials plus travel
plus one add-on lands within $11 of the legal ceiling.

**My recommendation:** cap the top package so that **package + expected materials + travel stays
under ~$850**, leaving real headroom for approved additions. Rename the packages per
`brand/brand-direction.md` — "Standard" is now the company name and collides. Re-price after ten
jobs with measured time, which is what Phase 2's milestone exists to produce.

### 8. Insurance **[LAUNCH — hard gate]**

**My recommendation:** bind general liability before any site visit, and discuss tools coverage and
commercial auto exposure with a broker who writes for trades. This is the single largest cost item
and the public form stays disabled until it is marked complete in the launch checklist (`docs/03` §6).

### 9. Legal structure and counsel review **[LAUNCH]**

**My recommendation:** single-member LLC for liability separation, with a tax professional
confirming the election. Have counsel review the estimate, authorization, cancellation, and
change-order templates once — they are reused on every job, so the review amortizes immediately.

---

## Tier 3 — Decide later, with evidence

### 10. Coordinate outside providers from day one? **[LATER]**

**My recommendation:** no. Referring out is free, builds goodwill, and carries no licensing or
insurance exposure. *Coordinating* paid work by others is a different legal posture entirely. Refer
in Stage 1, revisit at Stage 3 with counsel.

### 11. Payment tooling **[LATER]**

**My recommendation:** Stripe Payment Links over Stripe Invoicing (saves the 0.4% invoicing fee),
and offer ACH for anything over ~$400 — the $5 cap saves roughly $17 on a $650 job. Phase 3.

### 12. Brand identity spend **[LATER]**

**My recommendation:** wordmark in a licensed typeface now, spend nothing on a logo, and put the
budget into real project photography. See `brand/brand-direction.md`.

### 13. Trademark clearance **[LATER, but before any spend]**

**My recommendation:** a clearance search in the relevant services class before signage, vehicle
lettering, or printing. "Pacific Standard" is a common phrase with existing users in other
categories — self-searching USPTO is free and not sufficient.

---

## Decisions I made on your behalf

Stated explicitly so you can overrule any of them. Each is reversible except where noted.

| Decision | Rationale | Reversible? |
|---|---|---|
| `projects` as a first-class entity (ADR-2) | California regulates the project, not the invoice | Expensive later — built in now |
| Customers approve via expiring links, no accounts (ADR-3) | Conversion, and no credential surface | Yes, additively |
| Compliance guards built in Phase 0, before UI | They are foundational, not a validation layer | — |
| Payments deferred to Phase 3 | The hard problem is scope→approval; Stripe is a week | Yes |
| Gallery ships empty rather than with stock photos | Blueprint forbids fake project photos; empty is more credible | Yes |
| No CMS — copy in the repo under CI lint | One wrong word is real legal exposure | Yes |
| ZIP gate in v1 | Out-of-area leads are the largest category of wasted owner time | Yes |
| Four process steps, not three — review is step two | The review step is the trust-builder and the compliance reality | Yes |
| Brand strings centralized (ADR-1) | Name is not cleared | — |
| Money as integer cents (ADR-7) | Eliminates a class of bug | — |
| No referral-compensation features | Real-estate and licensing rules unverified | Yes, after review |

---

## What I need next

Tier 1 is closed and Phase 0 can start. The next inputs I will need, in the order I will need them:

1. **Home base ZIP and drive-time tolerance** (decision 4) — needed before the ZIP gate and
   service-area page in Phase 1.
2. **Domain** (decision 5) — needed before email authentication, not before code.
3. **Insurance bound** (decision 8) — the hard launch gate. Nothing in code is blocked by it; going
   live is.

Everything else drops into configuration without refactoring.
