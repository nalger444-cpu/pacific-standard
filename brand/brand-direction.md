# Pacific Standard — Brand Direction

## The name

**Pacific Standard.** Coastal California, and a standard held to. It also echoes Pacific Standard
Time, which reads as regional, grounded, and unhurried. Against the brief's requested tone —
"professional, calm, precise, trustworthy, coastal/modern, not overly luxurious or gimmicky" — it
lands well. It does not over-promise, which matters for a business whose core discipline is *not*
over-promising.

### Honest assessment of the risks

| Risk | Detail | Mitigation |
|---|---|---|
| **Common phrase** | "Pacific Standard" is widely used across unrelated categories — a now-defunct magazine, bars and breweries, and others. Existing use in other classes does not block you, but it crowds search results and complicates clearance. | A real trademark clearance search in the relevant services class before any spend on signage or printing. Self-searching USPTO is free and insufficient. |
| **Domain** | `pacificstandard.com` is very likely registered. **My check in this container returned nothing for every candidate, including names that are certainly registered — DNS is unavailable here, so the result proves nothing.** Check at a registrar. | Likely outcomes: a `.co`, a qualified name (`pacificstandardprep.com`, `pacificstandardhome.com`), or an aftermarket purchase. Decide before printing anything. |
| **Says nothing about the service** | The name alone gives Google and a cold agent no signal about what you do. | Pair with a descriptor in the trade name and title tags: **"Pacific Standard — Listing Preparation"** or **"Pacific Standard Property Detail."** Use the bare wordmark only where context is already clear. |
| **"Standard" can read as baseline** | A small risk that "standard" is heard as "standard-grade" rather than "the standard." | Copy consistently uses it as a benchmark: *"finished to the Pacific Standard."* Never "standard service" or "standard package" — those collide with the name. Rename the packages accordingly. |

Not cleared, not registered. Treated as the working name in code via `config/brand.ts` (ADR-1), so a
forced change is a one-file edit.

## Voice

Calm, specific, concrete. Short declarative sentences. Name the actual thing — *nail holes,
baseboard scuffs, paint chips on the garage door* — rather than gesturing at outcomes.

| Write | Don't write |
|---|---|
| "We fill nail holes and touch up the paint around them." | "We transform your home." |
| "Touch-ups may not blend perfectly. Here's why." | "Flawless, invisible repairs." |
| "We review the scope before we schedule." | "Book instantly." |
| "If we find water damage, we'll tell you and refer you." | "We handle everything." |
| "Projects under our size limit." | "Any job, big or small." |

Superlatives are off the menu. So is anything implying a sale price or days-on-market effect. The
voice earns trust by being the only vendor on the page willing to say what it does not do.

**On the licensing disclosure:** set it in the same size and weight as the rest of the footer — not
9px grey. A disclosure that looks hidden reads as something being hidden. Stated plainly, it is a
credibility asset: this business tells you the truth about itself.

## Color

Warm white and charcoal with a single muted coastal accent. No navy-and-gold, no gradients, no
luxury signaling — the brief explicitly warns against imagery that makes the service look
inaccessible to an ordinary seller.

| Token | Hex | Use |
|---|---|---|
| `bone` | `#F8F6F2` | Page background |
| `paper` | `#FFFFFF` | Cards, form surfaces |
| `sand` | `#EDE8E0` | Subtle fills, table stripes, dividers |
| `charcoal` | `#24262B` | Primary text, wordmark |
| `graphite` | `#5A6068` | Secondary text, labels |
| `tide` | `#2F5D63` | Primary accent — buttons, links, active states |
| `tide-deep` | `#234A4F` | Hover and pressed |
| `sage` | `#7C8C7A` | Decorative fills only — **never text** |
| `success` | `#2F6B4F` | |
| `caution` | `#8A6220` | Used by the ceiling-headroom indicator |
| `error` | `#8C2F2F` | |

`tide` on `bone` measures roughly **6.4:1** — passes WCAG AA for body text, not just large text.
`graphite` on `bone` passes AA for body text. `sage` does not and is restricted to fills; a CI check
should enforce that restriction rather than trusting it.

## Typography

- **Display:** **Fraunces** (variable, low wonk/soft settings) — warm, crafted, slightly editorial.
  It signals care and handwork, which is the product. Conservative alternate if Fraunces reads too
  characterful in context: **Source Serif 4**.
- **UI and body:** **Inter** (variable). Neutral, excellent at small sizes, strong numerals for
  estimates and invoices.
- Both **self-hosted via `next/font`** — no third-party font request, better LCP, no privacy
  consideration.
- Type scale: 14 / 16 / 18 / 21 / 28 / 36 / 48. Generous line height (1.6 body). Measure capped
  around 68 characters.
- Tabular numerals wherever money appears. Non-negotiable on estimates and invoices.

## Logo

**Wordmark only.** No illustrated house, no roofline, no paintbrush — every competitor has one and
they are indistinguishable at favicon size.

- Primary: `Pacific Standard` set in Fraunces, tight tracking, charcoal
- Secondary lockup: wordmark above a thin `tide` rule — a horizon line, the only graphic device
- Monogram for favicon and app icon: `PS` in Fraunces, charcoal on bone
- Minimum clear space: cap height on all sides

A wordmark in a licensed typeface costs nothing and looks more credible than a cheap custom mark.
Spend the logo budget on real project photography instead — that is what actually converts an agent.

## Imagery

- Real properties, real work, real before-and-afters. Nothing else.
- Natural light, no heavy grading, no wide-angle distortion
- **Ordinary South Orange County homes** — not magazine interiors. A seller must see their own house.
- Detail crops over room-wides: the business is about the thing at 18 inches, and a close crop of a
  filled nail hole communicates more than a staged living room
- The gallery ships empty with an honest note rather than stock imagery (`docs/04`)

## Package naming

The blueprint's names need revision now that "Standard" is the company name:

| Blueprint | Problem | Suggested |
|---|---|---|
| Quick Refresh | fine | **Single Room** |
| Pre-Sale Refresh | fine | **Pre-Listing** |
| Listing-Ready Refresh | fine | **Full Punch List** |
| Follow-Up Visit | **Also a compliance problem** — see `docs/03` §1 | **Second Visit**, and only ever within one project's approved scope and aggregate |

Naming them by what they cover rather than by an adjective also makes the scope self-explanatory,
which reduces the scope conversations that cost the most time.

## Applications

- **Agent one-pager** — the printed leave-behind. Wordmark, four service lines, what gets referred
  out, QR to `/estimate`, phone, and the disclosure. One side. Matte stock.
- **Site footer** — contact, hours, service area, legal links, disclosure block.
- **Estimate and invoice PDFs** — same type system; tabular numerals; exclusions block visually equal
  in weight to the scope block, never smaller.
- **Vehicle and signage** — hold until licensing posture is settled. Under §7048(c)(1), advertising
  that *suggests* contractor status can defeat the exemption, and a sign is advertising.
