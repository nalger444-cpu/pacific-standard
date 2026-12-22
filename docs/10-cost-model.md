# Software and Infrastructure Cost Model

All figures are **planning estimates that must be verified on each vendor's current pricing page**
before being relied on. Vendor pricing changes frequently and several figures below could not be
confirmed from the sources checked — those are marked.

## Recurring monthly — launch configuration

| Item | Estimate | Notes |
|---|---|---|
| Vercel Pro | ~$20 / seat | **Unconfirmed price.** Hobby is not permitted for commercial use (ADR-6). |
| Supabase | $0 → $25 | Free tier covers launch volume. Pro needed for daily backups and no project pausing — worth taking at launch for a business database. |
| Resend | $0 → $20 | Free tier covers early volume; paid tier when it does not. |
| Domain | ~$1–2 | Amortized annual. |
| Cloudflare Turnstile | $0 | |
| Sentry | $0 | Developer tier. |
| Uptime monitoring | $0–7 | |
| Analytics | $0–9 | Vercel Web Analytics or Plausible. |
| Google Workspace | ~$7 | Business email on the domain. Avoid a gmail.com address on agent-facing material. |
| **Launch total** | **~$30–55 / mo** | Lower bound uses free tiers throughout. |
| **Realistic steady state** | **~$75–95 / mo** | Supabase Pro + Resend paid + monitoring + analytics. |

## Per-transaction

| Item | Rate | Notes |
|---|---|---|
| Stripe card processing | 2.9% + $0.30 | Standard US online rate — verify. |
| Stripe Invoicing | +0.4% per paid invoice (Starter) | **Stacks on top of processing**, it does not replace it. |
| Stripe ACH | 0.8%, **capped at $5.00** | Verify the cap is current. |

**Worked example on a $650 job paid by card:** 2.9% ($18.85) + $0.30 + 0.4% ($2.60) = **$21.75**,
about **3.3%**.

Two operator conclusions follow:

1. **Use Payment Links rather than Stripe Invoicing where you can.** The 0.4% invoicing fee buys
   dunning and hosted invoice management. At this volume, reminder emails you already send in Phase 3
   do the same job, and Payment Links avoid the fee.
2. **Offer ACH for anything over ~$400.** At the $5 cap, ACH on a $650 job costs $5 instead of
   $21.75 — a ~$17 saving, which on a job whose materials cost $60 is a material share of margin.
   Agents and property managers will use it; homeowners mostly will not.

Processing fees are recorded in `payments.fee_cents` so gross margin reflects reality rather than
list price.

## One-time

| Item | Estimate | Notes |
|---|---|---|
| Domain, first year | $12–40 | Depends on TLD and whether the preferred name requires a premium or an aftermarket purchase — **unknown until checked**. |
| Trademark clearance search | $0–1,500 | Self-search is free and insufficient. A clearance opinion for a common-phrase name is money well spent here. |
| Logo and brand assets | $0–2,500 | A wordmark in a licensed typeface costs almost nothing. See `brand/brand-direction.md`. |
| Real project photography | $0–600 | Owner's phone is genuinely adequate for before/after. A half-day shoot for the hero and About imagery is the one place paid photography earns its cost. |
| A2P 10DLC registration | Low tens of dollars + per-campaign fees | **Verify with provider.** Required before SMS (ADR-5). |

## What this deliberately excludes

This is **software cost only**. It is not a startup budget. Per blueprint §17, the real budget must
add entity formation, city business licenses, **general liability insurance** (the largest and most
important line, and a launch gate), equipment and consumables, phone, marketing materials, fuel and
parking, taxes and bookkeeping, and a contingency reserve.

The blueprint's own warning is worth repeating: **a $440 equipment list does not mean the business
can launch for $440.** Software is roughly $50–100 a month. Insurance, licensing, and legal review
will exceed the software cost by an order of magnitude in year one, and they are what make the
business lawful rather than merely functional.

## Cost sensitivity

If monthly cost must approach zero: Cloudflare Workers + Neon free tier + Resend free tier runs at
roughly the domain cost alone. The trade is operational work and losing Vercel's preview-per-PR
workflow — a reasonable trade for a solo operator with time but not cash, and a poor one if the
owner's hours are better spent on agent outreach. **My recommendation is to pay the ~$75/month** and
spend the recovered hours selling, which at a $500 average ticket pays for the year with one job.

Sources: [Stripe Invoicing pricing](https://stripe.com/en-us/invoicing/pricing) · [Stripe US pricing](https://stripe.com/pricing) · [Vercel plans](https://vercel.com/docs/plans)
