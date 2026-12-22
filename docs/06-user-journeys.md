# User Journeys

## Journey A — Listing agent, deadline pressure

**Danielle, agent in Mission Viejo. Listing goes live Friday. Photographer books Thursday 9am.
It is Monday afternoon.**

| Step | What happens | System behavior |
|---|---|---|
| 1 | Walks the property at the listing appointment, notices nail holes in the primary bedroom, a scuffed baseboard run in the hall, two paint chips on the garage door. | — |
| 2 | Searches "pre listing touch ups mission viejo" on her phone, or uses a card from a previous job. | Local SEO page or direct. Mobile-first, sub-2s load. |
| 3 | Taps "Request an Estimate." Enters address and **Thursday as the deadline** in step one. | ZIP checked against allowlist immediately. Deadline becomes the inbox sort key. |
| 4 | Checks three services, types two sentences, uploads four photos from her camera roll. | Direct-to-private-storage upload with progress. EXIF stripped server-side. |
| 5 | Selects "real estate agent," consents, submits. | Lead created with consent timestamp and policy version. Confirmation email to her; notification to owner. |
| 6 | **Within hours** receives an estimate email. | Owner screened the scope, built the estimate, ceiling headroom checked, sent. |
| 7 | Opens the link on her phone. Sees: itemized scope by room, total, **explicit exclusions**, the blend-limitation note, validity date. No login. | Tokenized view. First view recorded; `estimate.status → viewed`. |
| 8 | Taps Approve. Types her name. | Approval row written with IP, user agent, terms version, PDF snapshot. `project → approved`. |
| 9 | Receives appointment confirmation for Wednesday morning. | Job created; Google Calendar event written to owner's calendar. |
| 10 | Gets a completion email Wednesday with before/after photos. | Job gated: could not start without before photos, could not complete without after photos and notes. |
| 11 | Photographer shoots Thursday. House looks finished. | — |
| 12 | Next listing, she skips search entirely. | Repeat-customer source; her agent record accumulates project history. |

**Where this journey breaks, and what catches it**

- *She is out of area.* Step 3 declines politely before she invests effort, and suggests nothing false.
- *A photo shows a water stain.* Screening flags it (D1), the related line item is blocked (D2), and
  the estimate goes out with that item excluded plus a referral — which is a better outcome for her
  than a surprise on site, and she will remember it.
- *The punch list is bigger than $999.* The builder blocks at the ceiling (C3). The owner sends an
  estimate for the portion that fits and refers the rest. Honest, and it keeps the exemption intact.
- *Home is pre-1978.* Screening gate (L4) runs before an estimate can go out; sanding items get
  flagged (L5).

## Journey B — Homeowner, first time selling

**Robert, Laguna Niguel, 1974 build, listing in three weeks. Has never hired for anything like this.**

His needs differ from Danielle's in three ways the product must respect: he does not know what the
service is called, he does not know what is reasonable to ask for, and he is worried about being
upsold.

| Step | What happens | System behavior |
|---|---|---|
| 1 | Agent says "get the nail holes handled." He searches vaguely. | — |
| 2 | Lands on home. The **"what we don't do"** block tells him more than the services list. | Boundaries on the homepage, not buried. |
| 3 | Reads `/pricing`. Sees ranges and the project-size limit explained plainly. Not upsell-shaped. | Static page, no calculator, no instant quote. |
| 4 | Uses `/estimate`. Answers "unsure" to year built. | `year_built = null`, treated as pre-1978 (L2). |
| 5 | Uploads phone photos, some blurry. | Accepted; owner can request more via `needs_information`. |
| 6 | Owner replies asking for one clearer photo of the hallway. | Lead status `needs_information`; templated email; thread recorded in activity log. |
| 7 | Estimate arrives: three rooms, itemized, $610, exclusions listed, blend note included. | Pre-1978 screening passed with disturbed area under threshold; sanding item HEPA-documented. |
| 8 | He is surprised touch-ups may not blend. Reads the note. Approves anyway, expectations set. | The disclosure is non-removable (A5) — this is exactly the dispute it prevents. |
| 9 | Work done. Before/after photos. He is asked for permission to use two of them. | `photo_permissions` record with signed artifact; revocable. |
| 10 | Review request after completion. Refers his neighbor. | Attribution recorded. |

## Journey C — The owner, operating the business

This is the journey most often under-designed, and it determines whether the software is used or
abandoned.

**Morning, phone, coffee.** Opens `/admin`. One screen answers three questions:

1. **What is due soonest?** Leads and projects sorted by *deadline*, with days-remaining badges.
   Not "newest first" — a lead with a Thursday listing outranks one that arrived an hour ago.
2. **What is blocked on me?** Estimates sent but unviewed for 48h. Approved projects not yet
   scheduled. Jobs completed but not invoiced.
3. **What is today?** The day's visits with addresses and access notes, tap-to-navigate.

**Working a lead** — one screen, no tab-hopping: photos at full size, the stated scope, the
screening form inline, and the estimate builder beneath it. The builder shows **remaining headroom
against the ceiling as a running number**, so the constraint is visible while pricing, not
discovered at send time.

**On site** — the job page is the mobile interface: before photos (required to start), access
notes, approved scope with the exclusions visible so scope creep is answerable on the spot, after
photos and notes (required to complete), customer signoff.

**Friday afternoon** — review the week: jobs completed, average ticket, hours per job, materials
cost, callbacks. Phase 3 renders these; Phase 1–2 at least capture the data so the history exists
when the views ship.

### The failure mode this is designed against

Owner-operated service businesses abandon their software when the software asks for data that does
not help them *that day*. Every required field in this system must earn its place by either (a)
being legally required, or (b) appearing on a screen the owner reads. Fields that are neither get
cut. That rule is worth applying in review on every PR.
