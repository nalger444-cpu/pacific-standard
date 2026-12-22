# MVP Scope

## The test the MVP has to pass

> A listing agent in Mission Viejo, on her phone, between showings, can describe a punch list,
> send four photos, get a priced and screened estimate the same day, approve it with one tap,
> see the work documented, and pay — without a phone call, an account, or a PDF attachment.

Everything that serves that sentence is in. Everything else waits.

## In scope — v1 (Phases 1 and 2)

**Public**
- Eight marketing pages, statically rendered, mobile-first
- Multi-step estimate request form with private photo upload
- Service-area ZIP gate that politely declines out-of-area inquiries at submit time
- Turnstile + honeypot + rate limiting
- Compliance disclosure rendering from `config/compliance.ts`
- Privacy policy and terms, versioned in code

**Customer-facing, no login**
- Tokenized estimate view with structured scope, exclusions, blend disclosure, and one-tap approve/decline
- Approval evidence capture and PDF snapshot
- Email confirmations at each step

**Admin**
- Single admin login with MFA
- Lead inbox **sorted by listing deadline**, not creation date
- Lead detail with photo review, status, internal notes
- Convert lead → customer + property + project
- Screening form (permit, lead paint, observed conditions) with pass/fail gating
- Estimate builder with live ceiling headroom and hard block
- Same-property project lookback prompt
- Send estimate; track viewed/approved/declined
- Convert approved estimate → scheduled visit
- Day/week schedule list + Google Calendar write-through
- Before/during/after photo capture with mandatory gates
- Mark complete with notes and customer signoff
- Launch checklist gate
- Activity log on every entity

## Explicitly out of v1

| Deferred | Why, and when it returns |
|---|---|
| Invoices and payments | Phase 3. The first jobs can be invoiced by hand while the core workflow is proven. Building Stripe before the approval flow works is building the end of the funnel first. |
| SMS notifications | Phase 3 — ADR-5. Start 10DLC registration in Phase 2. |
| Customer self-scheduling | Phase 3, as "propose three windows." Open booking conflicts with screening gates. |
| Customer portal | Phase 4, and only if tokenized links prove insufficient. They probably will not. |
| Agent / referral portal | Phase 4 |
| Staff accounts and job assignment | **Blocked on licensing**, not on engineering (C7) |
| Referral compensation | Blocked pending real-estate and licensing review |
| Public before/after gallery | Phase 2 *content*, but only once real permissioned photos exist. Ships as an empty, honest state — never with stock imagery. |
| Reviews collection | Phase 3 |
| Reporting dashboard | Phase 3, as SQL views |
| Multi-service vendor coordination | Phase 4+, and a different business |

## Scope decisions I'd defend

**No CMS.** Marketing copy is legally sensitive here — a single wrong word ("licensed," "certified,"
"inspection") creates real exposure. Copy under code review with a CI lint rule blocking forbidden
phrases is safer than a CMS where it can be edited at 11pm.

**Invoices after approval, not alongside.** The blueprint puts payments in Phase 3 and I agree
strongly. The hard part of this business is turning a vague inquiry into an approved, screened,
documented scope. Payment is a solved problem you can hand to Stripe in a week. Do the hard part
first and invoice by hand for the first ten jobs — you will learn what the invoice should say.

**The gallery ships empty.** The blueprint forbids fake project photos and it is right. An empty
gallery with "we are photographing our first projects now" is more credible to an agent than stock
images they have seen on four other sites. It also creates urgency to collect real permissioned
photos from job one.

**The ZIP gate is v1, not a nicety.** Out-of-area leads cost the owner more time than any other
category of waste, and a ZIP allowlist is an afternoon of work. It also prevents the site from
implying coverage that does not exist, which blueprint §2 explicitly warns against.
