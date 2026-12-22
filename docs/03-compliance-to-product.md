# Compliance → Product Requirements

This document converts California regulatory constraints into concrete software requirements.
It is the most important document in this repository, because it changes the data model, not
just the copy.

**Not legal advice.** Verify every item below with CSLB, a California-licensed attorney, and an
insurance broker before advertising or accepting work. Sources cited for rechecking.

---

## 1. The $1,000 ceiling is the central architectural constraint

### What the rule appears to be

AB 2622 (Carrillo, Chapter 240, Statutes of 2024) raised California's minor-work exemption in
Business & Professions Code §7048 from $500 to $1,000, effective January 1, 2025. To operate
without a contractor license, **all three** conditions must hold:

1. The aggregate contract price for **labor, materials, and all other items** is **less than $1,000**
2. The work does **not require a building permit** of any kind
3. The person does **not employ or hire anyone** to assist with or perform the work

Two further points matter more than the threshold itself:

- **CSLB counts the project, not the invoice.** Work on a larger project may not be broken into
  smaller invoices to fit the exemption.
- **Advertising while unlicensed is only lawful if the advertisement states you are not licensed.**
  B&P §7027.2 permits an unlicensed person to advertise for work under the threshold *provided the
  advertisement discloses that the person is not licensed*. B&P §7027.1 makes advertising without a
  license a misdemeanor. Per §7048(c)(1), an advertisement that *suggests* contractor status
  defeats the exemption entirely.

> Caveat: the above is assembled from contractor-licensing and law-firm summaries, not from the
> statutory text. Several databases still show the superseded $500 figure. Confirm against the
> enacted AB 2622 and current §7048 / §7027.2 at leginfo.legislature.ca.gov and the CSLB industry
> bulletin before launch. Senate Bill 779 raised minimum civil penalties effective July 1, 2026.

### Where the blueprint collides with it

This is the blueprint's most serious unaddressed problem. Section 4 proposes:

| Component | Amount |
|---|---|
| Listing-Ready Refresh | $499–$699 |
| Materials billed separately | + unspecified |
| Travel fee | + unspecified |
| "Approved add-ons" / out-of-scope work | + unspecified |
| **Realistic total** | **$850–$1,100+** |

A $699 package with $90 of paint, a $50 travel fee, and one $150 approved add-on is **$989** —
eleven dollars of headroom. Add a second add-on and the business is performing unlicensed
contracting, which is a misdemeanor exposure, voids most liability coverage for the work, and
makes the contract unenforceable for collection.

The blueprint also proposes a "Follow-Up Visit — from $149" package for "approved remaining
touch-ups." If that follow-up is part of the same punch list, it is plausibly the same *project*,
and the two invoices aggregate. The blueprint warns against split invoicing in §6 and then
proposes a package that invites it in §4. **These two sections contradict each other.**

### What the software must therefore do

These are v1 requirements, not Phase 3 niceties.

| # | Requirement | Enforcement point |
|---|---|---|
| C1 | A `projects` table is the unit of account, sitting between Property and Estimate. Estimates, visits, and invoices all hang off a project. | Schema |
| C2 | Every project carries a live `aggregate_price_cents` = approved estimate + approved change orders + materials + travel + tax. All of it. | DB-computed, constraint-checked |
| C3 | The estimate builder displays remaining headroom against a configurable ceiling and **blocks sending** an estimate that crosses it while `LICENSE_STATUS` is unlicensed. Not a warning. A block, with a documented override that writes to the activity log. | Server action guard |
| C4 | When a new estimate is drafted for a property with a project in the last N days (default 90), the builder surfaces the prior project and requires an explicit, logged answer to "same project or separate project?" | Server action guard |
| C5 | An estimate cannot be sent until a permit screening is recorded: `permit_required ∈ {no, yes, unknown}`. `yes` or `unknown` blocks sending. | Screening gate |
| C6 | Projects record `exemption_basis` — which legal posture this specific project relies on. | Schema |
| C7 | No staff/assignee **feature** ships while `LICENSE_STATUS = 'unlicensed_minor_work'` — no assignment UI, no multi-user login, no per-user permissions. Employing anyone voids the exemption. The schema keeps nullable, unused **seams** (`jobs.assigned_user_id`, `users.role`) so licensure makes staff additive. The Phase 4 "staff accounts" feature has a *licensing precondition*, not a technical one. | Feature flag + schema seam |
| C8 | Site-wide and on every estimate, invoice, and emailed PDF: the not-licensed disclosure renders automatically whenever `LICENSE_STATUS` is unlicensed. It is not a content-editable block an operator can delete. | Layout component |

### The flag that makes this scale

```ts
// config/compliance.ts — single source of truth
export const COMPLIANCE = {
  licenseStatus: 'unlicensed_minor_work',   // | 'licensed'
  cslbLicenseNumber: null,                   // string once licensed
  projectCeilingCents: 99_900,               // under $1,000; raise/remove when licensed
  ceilingHardBlock: true,
  sameProjectLookbackDays: 90,
  requirePermitScreening: true,
  staffAccountsEnabled: false,               // must stay false while unlicensed
  staffSchemaSeams: true,                    // nullable assignee/role columns exist, unused
} as const;
```

One flag flip changes: site disclosure → license number, ceiling guard → relaxed, staff accounts →
available, service menu → expanded. **This is how "start simple, scale into a full
property-preparation business" is actually achieved** — the growth path is a configuration change
plus new feature flags, not a rewrite.

### The strategic recommendation I'd push on

The unlicensed path structurally caps this business at roughly **$999 per project**. The blueprint's
own Stage 2 ("trusted listing-prep specialist") and Stage 4 ("property-preparation company") cannot
be reached from inside the exemption. You cannot hire a helper, cannot exceed the ceiling, and
cannot advertise without declaring you are unlicensed — which is a real conversion cost when
competing against licensed firms for agent trust.

**This is the path chosen (2026-12-22):** treat unlicensed operation as a 6–12 month validation
window, not the business model, and begin the **C-33 (Painting and Decorating)** license path in parallel. C-33 is the
natural classification for this scope. It requires documented journey-level experience, an exam, a
bond, and insurance — verify current requirements with CSLB, as the experience requirement is the
long pole and may be the binding constraint. The platform should be built so that getting licensed
is a config change, which is exactly what C8 and the flag above deliver.

Sources: [Dunn DeSantis Walt & Kendrick on AB 2622](https://www.ddwklaw.com/2025/02/20/unlicensed-contractors-can-work-on-higher-valued-projects/) · [B&P §7027.2 text](https://california.public.law/codes/business_and_professions_code_section_7027.2) · [CSLB building official guide](https://www.cslb.ca.gov/about_us/faqs/building_official_information_guide.aspx) · [AB 2622 summary](https://contractorexamschools.com/understanding-californias-new-1000-threshold-for-unlicensed-work/) · [CSLB](https://www.cslb.ca.gov/)

---

## 2. Pre-1978 housing and lead paint

### What the rule appears to be

EPA's Renovation, Repair and Painting (RRP) rule applies to paid work disturbing painted surfaces
in pre-1978 housing. The **minor repair and maintenance exemption** covers work disturbing
**6 square feet or less of interior painted surface per room** (20 sq ft exterior). EPA's 2026
small entity guide states this threshold.

Three things make this narrower than it sounds:

- The exemption **does not apply** to window replacement, demolition, or **prohibited work
  practices**. Open-flame burning and **high-speed sanding without HEPA containment are prohibited
  practices** — and the blueprint's service menu explicitly includes "light sanding."
- Sources disagree on whether the 6 sq ft limit is counted per room per project or cumulatively.
  40 CFR 745.83 must be read directly.
- HUD's parallel definition is stricter (2 sq ft interior).

California's status is unresolved in public sources. California appears to still be
**EPA-administered** for RRP, while CDPH separately runs a Lead-Related Construction certification.
SB 1076 directed CDPH to pursue EPA authorization by July 1, 2026 — whether that happened is not
confirmable from the sources I found. Check EPA's state authorization page and CDPH's Childhood
Lead Poisoning Prevention Branch directly.

### What the software must do

| # | Requirement | Enforcement point |
|---|---|---|
| L1 | `properties.year_built` is captured. `built_pre_1978` is derived, never hand-entered. | Schema |
| L2 | The public estimate form asks year built, with "unsure" allowed. "Unsure" is treated as pre-1978 until confirmed. | Form |
| L3 | Estimate line items capture `disturbed_area_sqft` and `room_label` for any item that abrades, sands, scrapes, or patches a painted surface. | Schema |
| L4 | For a pre-1978 property, an estimate cannot be sent until a lead screening records `lead_paint_posture`, and the per-room disturbed-area total is shown against the 6 sq ft threshold. | Screening gate |
| L5 | Any line item flagged `involves_sanding` on a pre-1978 property raises a prohibited-practice warning requiring documented HEPA containment or removal of the item. | Estimate builder |
| L6 | Pre-1978 jobs require the EPA "Renovate Right" pamphlet acknowledgement to be recorded with a timestamp before scheduling. | Job gate |

Sources: [EPA 2026 Small Entity Compliance Guide](https://www.epa.gov/system/files/documents/2026-05/508-small-entity-guide-2026.pdf) · [EPA RRP program](https://www.epa.gov/lead/renovation-repair-and-painting-program) · [CHHC on SB 1076](https://cahealthyhousing.org/wp-content/uploads/2024/04/CHHC-March-21-2024-Rev-1-CLEAN.pdf) · [NCHH state program management](https://nchh.org/information-and-evidence/healthy-housing-policy/national/keystone-federal-policy/rrp/how-states-territories-and-tribes-manage-rrp-and-abatement/)

---

## 3. Material defect disclosure — the reputational landmine

The blueprint is right to prohibit concealing defects, and this needs teeth in software. A business
that paints over a water stain before a sale is a participant in non-disclosure, and the
before-photos in its own database are the evidence.

| # | Requirement | Enforcement point |
|---|---|---|
| D1 | A fixed `observed_conditions` checklist on every screening: water staining, suspected mold, cracking suggesting movement, pest damage, electrical, unknown. | Screening |
| D2 | Checking any condition **blocks** related line items from the estimate and forces one of: refer out, or proceed with a written customer acknowledgement that the cosmetic work does not address the condition. | Estimate builder |
| D3 | Before-photos are mandatory before a job can move to `in_progress` — not optional documentation, a state-machine precondition. | Job gate |
| D4 | Referrals out are recorded as project outcome `referred_out` with the partner and reason, so the business can demonstrate a pattern of correct escalation. | Schema |

This is also the best marketing asset the business has. "We document what we find and tell you when
something needs a specialist" is a genuinely differentiated promise to an agent, and it is
defensible because the system produces the record.

---

## 4. Written authorization and scope evidence

California home-improvement contract requirements may apply depending on structure and scope —
verify. Independently, scope disputes are the primary operational risk in cosmetic work, because
touch-ups visibly do not blend and customers are surprised by it.

| # | Requirement | Enforcement point |
|---|---|---|
| A1 | Estimates are **versioned and immutable once sent**. Edits create a new version; the prior version stays readable. | Schema |
| A2 | Approval captures: version id, timestamp, approver name and email, IP, user agent, terms version, and a rendered PDF snapshot stored in object storage. | Approvals table |
| A3 | **Exclusions are structured data, not prose.** Every estimate carries an explicit exclusions list, and the blend-limitation disclosure is non-removable. | Schema + layout |
| A4 | Change orders are first-class. Out-of-scope work requires a new approved change order before the job can record it as performed. | Schema |
| A5 | The blend-limitation language ("spot touch-ups may not blend perfectly due to age, fading, sheen, texture, or prior paint differences") renders on every estimate automatically. | Layout component |

---

## 5. Insurance, privacy, and other gates

| Item | Requirement |
|---|---|
| Insurance | General liability must be bound **before** any site visit. The admin has a hard launch checklist gate; the public form cannot go live until `INSURANCE_BOUND` is set. |
| "Licensed and insured" | The string must be impossible to render while unlicensed. Lint rule in CI blocking the phrase outside of compliance config. |
| Photo privacy | Customer property photos are private by default. Public gallery use requires a recorded, revocable written permission per photo set, with the permission artifact stored. |
| EXIF/GPS | All uploaded images are re-encoded server-side with EXIF stripped. A listing photo carrying a client's home GPS coordinates is a privacy incident. |
| CCPA-style requests | Export and delete flows for a customer's data, with the activity log retained in de-identified form. |
| Referral compensation | The blueprint correctly flags this. Any referral-fee feature is blocked until real-estate licensing and RESPA-adjacent rules are checked. Do not build it in Phase 3. |

---

## 6. Launch gate checklist (blocks the public form going live)

The admin dashboard ships with a launch checklist that keeps the public estimate form disabled
until each item is explicitly marked complete, with a date and a note:

- [ ] Business entity formed and registered
- [ ] City business license(s) obtained for home city and service cities as required
- [ ] EIN obtained, business bank account open
- [ ] General liability insurance **bound**, certificate on file
- [ ] CSLB posture confirmed in writing; disclosure wording verified against §7027.2
- [ ] Decision recorded on EPA RRP / CDPH applicability for pre-1978 work
- [ ] Written estimate, authorization, cancellation, and change-order templates reviewed by counsel
- [ ] Privacy policy and terms published, versioned in code
- [ ] Service-area ZIP allowlist and travel policy configured
- [ ] Transactional email domain authenticated (SPF, DKIM, DMARC)
- [ ] Stripe account activated and verified

Making this a software gate rather than a wiki page is deliberate: it is the difference between a
checklist that exists and a checklist that is binding.
