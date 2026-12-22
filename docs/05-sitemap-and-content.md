# Sitemap and Page-by-Page Content

Design direction and voice: `brand/brand-direction.md`. Copy guardrails: forbidden phrases are
enforced by CI, see `docs/07`.

## Public sitemap

```
/                      Home
/services              What is and is not included
/pricing               Packages, ranges, what changes the price
/for-realtors          Agent-specific workflow            ← highest-value page
/before-after          Gallery (ships empty and honest)
/service-area          Real coverage + travel policy
/about                 Owner, standards, why this exists
/estimate              Request an estimate (multi-step)
/faq                   Objection handling
/contact               Phone, email, hours, area
/legal/privacy         Versioned
/legal/terms           Versioned
```

## Page-by-page

### `/` — Home

| Section | Content |
|---|---|
| Header | Wordmark, nav, phone (tap-to-call on mobile), "Request an Estimate" |
| Hero | H1: *The finishing details that help a home feel listing-ready.* Sub: *Small cosmetic touch-ups for homeowners and real estate professionals preparing a property for market.* Primary CTA: Request an Estimate. Secondary: For Realtors. |
| Problem → solution | Three or four lines naming what shows up in listing photos: nail holes, scuffed baseboards, paint chips, unfinished edges. Written to the *photo*, because that is when sellers notice. |
| Service cards | Wall touch-ups · Trim and baseboards · Paint chips · Nail holes · Small finishing details. Each links into `/services`. |
| Process | Send details → We review the scope → Approve the estimate → We complete the touch-ups. **Four steps, not three** — the review step is the trust-builder and the compliance reality. |
| Boundaries | A short, plainly-worded "what we don't do" block **on the homepage**. Counter-intuitive and correct: it is the strongest credibility signal on the page and it pre-filters bad leads. |
| Gallery teaser | Real photos only, or an honest placeholder. |
| For agents | Deadline-aware scheduling, one point of contact, documented before/after. CTA to `/for-realtors`. |
| Service area | Named cities actually served + travel note. |
| FAQ teaser | Three highest-objection questions. |
| Final CTA + footer | Contact, hours, legal links, **compliance disclosure block**. |

### `/services`

Two columns, equal visual weight: **Included** and **Not included — we'll refer you**. The
exclusions list is not fine print; it is half the page. Each exclusion names the kind of
professional to call instead, which converts a rejection into a service.

Closing block: scope is reviewed before work is scheduled, because a task that looks small in a
photograph sometimes is not.

### `/pricing`

Package table from blueprint §4 with ranges and time allowances. Then, prominently:

- What is included in a package, and what is quoted separately (paint, color matching, high
  ceilings, difficult access, extra labor)
- Minimum service charge and travel policy
- **Why the price has a ceiling** — a short, non-defensive paragraph stating the project limit the
  business operates under while unlicensed. This is required disclosure made into a trust signal:
  "we work within a defined project size, and we will tell you when a job is bigger than that."
- Time allowances are not a promise of unlimited tasks

No calculator. A calculator would imply an instant quote, and blueprint §4 explicitly forbids
auto-confirming unreviewed jobs.

### `/for-realtors` — the page that matters most

Agents are the repeat-revenue segment. This page is written to an agent's actual anxiety: *will this
vendor make me look bad before my photo shoot?*

- Deadline-first intake: listing date is the first field, not the last
- What they receive: a priced scope with explicit exclusions, before/after photos, and a clear
  escalation when something needs a specialist
- What they do not have to do: coordinate trades, chase updates, be on site
- Honest limits: project size ceiling, what gets referred out
- Repeat-partner contact path
- A downloadable one-page service sheet (the printed leave-behind from blueprint §14)
- No claims about sale price or days-on-market. Ever.

### `/before-after`

Only genuine, permissioned photos, each tied to a live `photo_permissions` record. Ships empty with
a plain statement that the first projects are being photographed. Revoked permission removes the
photo automatically.

### `/service-area`

Only cities actually served, matching the ZIP allowlist in `config/service-area.ts` — the page and
the form gate read the *same* config, so they can never disagree. Travel tiers stated plainly.
Cities under consideration listed separately as "not yet served," never blended in.

### `/about`

The owner, the standard, and why small details were worth building a business around. Honest and
specific. No manufactured credentials, no team page for a one-person company, no stock headshot.

### `/estimate` — four steps

1. **Property & deadline** — address, ZIP (triggers area check), listing/completion date, **year
   built with "unsure"** (L2), occupancy
2. **The work** — service checkboxes, free-text description, approximate rooms, paint availability
3. **Photos** — multi-upload, drag-drop, progress, clear "these stay private" statement
4. **Contact & consent** — name, email, phone, customer type, preferred contact, consent checkbox
   with policy version recorded

Behavior: real validation messages; file type and size validated client-side and re-validated
server-side; out-of-area ZIP shows a polite decline instead of submitting; success page states what
happens next and by when; confirmation email to customer, notification to owner; **no price and no
appointment is ever implied**.

### `/faq`

Does a touch-up blend invisibly? (No — and here is why.) Do you need my paint? What if the job is
bigger than it looked? Are you licensed? (Answered directly and accurately per compliance config.)
How fast can you come? Do you work in occupied homes? What happens if you find water damage or mold?
Do you work on pre-1978 homes? Who do you refer out to?

The licensing question gets a straight answer. Burying it costs more trust than answering it.

### `/contact`

Phone, email, hours, service area, response-time expectation. No contact form — `/estimate` is the
form, and two competing forms split conversion and create two inbox formats.

## Local SEO

One page per genuinely served city, only where coverage is real, each with distinct content — not a
template with the city name swapped, which Google treats as doorway pages. `LocalBusiness` and
`Service` structured data, driven from the same config as the service-area page. Google Business
Profile and Search Console from day one.
