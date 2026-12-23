/**
 * Compliance gates (docs/03-compliance-to-product.md).
 *
 * Framework-free and database-free by design: these take plain snapshots and
 * return structured failures, so they are testable in isolation and reusable
 * from a server action, a migration check, or a future API.
 *
 * A failure carries a `fix` string because docs/02 requires that an unmet
 * precondition be surfaced as the specific missing item with a way to resolve
 * it — never as a disabled button with no explanation.
 */

import { COMPLIANCE, ceilingApplies } from '@/config/compliance';
import { addCents, cents, formatUsd, subtractCents, type Cents } from './money';
import type {
  LeadPaintPosture,
  LineItemKind,
  ObservedCondition,
  PermitRequired,
} from './enums';

export interface GateFailure {
  /** Stable machine code, safe to branch on and to log. */
  readonly code: string;
  readonly message: string;
  /** What the operator should do about it. */
  readonly fix: string;
}

export type GateResult = { readonly ok: true } | { readonly ok: false; readonly failures: readonly GateFailure[] };

export const PASS: GateResult = { ok: true };

export function fail(...failures: readonly GateFailure[]): GateResult {
  return { ok: false, failures };
}

/** Merge several gate results, collecting every failure rather than short-circuiting. */
export function combine(...results: readonly GateResult[]): GateResult {
  const failures = results.flatMap((r) => (r.ok ? [] : r.failures));
  return failures.length === 0 ? PASS : { ok: false, failures };
}

export class ComplianceError extends Error {
  readonly failures: readonly GateFailure[];

  constructor(failures: readonly GateFailure[]) {
    super(`compliance gate failed: ${failures.map((f) => f.code).join(', ')}`);
    this.name = 'ComplianceError';
    this.failures = failures;
  }
}

export function assertGate(result: GateResult): void {
  if (!result.ok) throw new ComplianceError(result.failures);
}

/* ------------------------------------------------------------------ *
 * Snapshots
 * ------------------------------------------------------------------ */

export interface PropertySnapshot {
  readonly yearBuilt: number | null;
  /** Derived in Postgres as (year_built IS NULL OR year_built < 1978). */
  readonly builtPre1978: boolean;
}

export interface ScreeningSnapshot {
  readonly screenedAt: Date;
  readonly permitRequired: PermitRequired;
  readonly leadPaintPosture: LeadPaintPosture;
  readonly observedConditions: readonly ObservedCondition[];
  /** Square feet of painted surface to be disturbed, keyed by room label. */
  readonly disturbedAreaByRoom: Readonly<Record<string, number>>;
  readonly involvesSanding: boolean;
  readonly hepaContainmentDocumented: boolean;
  readonly renovateRightAckAt: Date | null;
}

export interface LineItemSnapshot {
  readonly description: string;
  readonly kind: LineItemKind;
  readonly totalCents: Cents;
  readonly roomLabel: string | null;
  readonly disturbedAreaSqft: number | null;
  readonly involvesSanding: boolean;
  /** Set when this item would touch a condition the screening observed (D2). */
  readonly relatedCondition: ObservedCondition | null;
}

export interface AggregateParts {
  readonly laborCents: Cents;
  readonly materialsCents: Cents;
  readonly travelFeeCents: Cents;
  readonly addOnsCents: Cents;
  readonly taxCents: Cents;
  readonly discountCents: Cents;
  readonly approvedChangeOrdersCents: Cents;
}

export interface PriorProjectSnapshot {
  readonly id: string;
  readonly reference: string;
  readonly createdAt: Date;
  readonly aggregateCents: Cents;
}

/* ------------------------------------------------------------------ *
 * C2 — the project aggregate
 * ------------------------------------------------------------------ */

/**
 * Everything the §7048 aggregate contract price includes: labour, materials,
 * travel, add-ons, tax, and approved change orders, less any discount.
 *
 * Change orders are included because they are the most likely way a project
 * quietly crosses the ceiling.
 */
export function computeProjectAggregate(parts: AggregateParts): Cents {
  const gross = addCents(
    parts.laborCents,
    parts.materialsCents,
    parts.travelFeeCents,
    parts.addOnsCents,
    parts.taxCents,
    parts.approvedChangeOrdersCents,
  );
  return subtractCents(gross, parts.discountCents);
}

/** Headroom remaining before the ceiling, for the live indicator in the builder. */
export function ceilingHeadroom(aggregate: Cents): Cents {
  if (!ceilingApplies()) return cents(Number.MAX_SAFE_INTEGER);
  return subtractCents(cents(COMPLIANCE.projectCeilingCents), aggregate);
}

/* ------------------------------------------------------------------ *
 * C3 — the ceiling guard
 * ------------------------------------------------------------------ */

export type CeilingStatus = 'ok' | 'warning' | 'exceeded';

/** Drives the live headroom indicator in the estimate builder. */
export function ceilingStatus(aggregate: Cents): CeilingStatus {
  if (!ceilingApplies()) return 'ok';
  if (aggregate >= COMPLIANCE.projectCeilingCents) return 'exceeded';
  if (aggregate >= COMPLIANCE.ceilingWarningCents) return 'warning';
  return 'ok';
}

export function checkCeiling(aggregate: Cents, overrideReason: string | null): GateResult {
  if (!ceilingApplies()) return PASS;

  const ceiling = cents(COMPLIANCE.projectCeilingCents);
  if (aggregate < ceiling) return PASS;

  if (!COMPLIANCE.ceilingHardBlock) return PASS;

  if (overrideReason !== null && overrideReason.trim().length >= 20) return PASS;

  return fail({
    code: 'ceiling_exceeded',
    message:
      `Project total ${formatUsd(aggregate)} reaches the ${formatUsd(ceiling)} limit. ` +
      'California B&P §7048 requires the aggregate price for labor, materials, and all other ' +
      'items to be strictly under $1,000 to rely on the minor-work exemption.',
    fix:
      'Reduce the scope, split it into a genuinely separate project at a different time, or ' +
      'refer the excess out. An override requires a written reason of at least 20 characters ' +
      'and is recorded in the activity log.',
  });
}

/* ------------------------------------------------------------------ *
 * C5 — permit screening
 * ------------------------------------------------------------------ */

export function checkPermitScreening(screening: ScreeningSnapshot | null): GateResult {
  if (!COMPLIANCE.requirePermitScreening) return PASS;

  if (screening === null) {
    return fail({
      code: 'screening_missing',
      message: 'No screening has been recorded for this project.',
      fix: 'Complete the screening form before sending an estimate.',
    });
  }

  if (screening.permitRequired === 'no') return PASS;

  return fail({
    code: screening.permitRequired === 'yes' ? 'permit_required' : 'permit_unknown',
    message:
      screening.permitRequired === 'yes'
        ? 'This work requires a building permit, which the minor-work exemption does not cover.'
        : 'Whether this work requires a permit has not been determined.',
    fix:
      screening.permitRequired === 'yes'
        ? 'Refer this project out to a CSLB-licensed professional and record the referral.'
        : 'Confirm the permit position with the city before sending an estimate.',
  });
}

/* ------------------------------------------------------------------ *
 * L4 / L5 — pre-1978 lead paint
 * ------------------------------------------------------------------ */

export function checkLeadPaint(
  property: PropertySnapshot,
  screening: ScreeningSnapshot | null,
  lineItems: readonly LineItemSnapshot[],
): GateResult {
  if (!property.builtPre1978) return PASS;

  if (screening === null) {
    return fail({
      code: 'lead_screening_missing',
      message: 'This property is pre-1978 (or the year built is unknown) and has not been screened.',
      fix: 'Record a lead-paint posture in the screening form.',
    });
  }

  const failures: GateFailure[] = [];

  if (screening.leadPaintPosture === 'unknown') {
    failures.push({
      code: 'lead_posture_unknown',
      message:
        'Lead-paint posture is unknown for a pre-1978 property. EPA RRP requirements may apply.',
      fix: 'Determine whether the work falls under the minor repair exemption, or refer it out.',
    });
  }

  const disturbing = lineItems.filter(
    (i) => i.involvesSanding || (i.disturbedAreaSqft ?? 0) > 0,
  );

  if (screening.leadPaintPosture === 'rrp_required_referred' && disturbing.length > 0) {
    failures.push({
      code: 'rrp_required_but_items_present',
      message:
        `This project was marked as requiring RRP-certified work, but ${disturbing.length} ` +
        'line item(s) still disturb painted surfaces.',
      fix: 'Remove the surface-disturbing items and refer that portion to a certified firm.',
    });
  }

  if (screening.leadPaintPosture === 'under_minor_threshold') {
    for (const [room, area] of Object.entries(screening.disturbedAreaByRoom)) {
      if (area > COMPLIANCE.rrpInteriorSqftPerRoom) {
        failures.push({
          code: 'rrp_area_exceeded',
          message:
            `${room}: ${area} sq ft of painted surface exceeds the ` +
            `${COMPLIANCE.rrpInteriorSqftPerRoom} sq ft per-room interior limit for EPA's minor ` +
            'repair and maintenance exemption.',
          fix: `Reduce the disturbed area in ${room} to ${COMPLIANCE.rrpInteriorSqftPerRoom} sq ft or less, or refer it out.`,
        });
      }
    }

    // High-speed sanding without HEPA containment is a prohibited practice, which
    // removes the exemption regardless of area.
    if (screening.involvesSanding && !screening.hepaContainmentDocumented) {
      failures.push({
        code: 'prohibited_practice_sanding',
        message:
          'Sanding a pre-1978 painted surface without documented HEPA containment is a prohibited ' +
          'practice, and the minor repair exemption does not apply regardless of area.',
        fix: 'Document HEPA containment, remove the sanding from scope, or refer it out.',
      });
    }
  }

  return failures.length === 0 ? PASS : fail(...failures);
}

/* ------------------------------------------------------------------ *
 * D2 — observed conditions block related work
 * ------------------------------------------------------------------ */

export function checkObservedConditions(
  screening: ScreeningSnapshot | null,
  lineItems: readonly LineItemSnapshot[],
  conditionAcknowledgedAt: Date | null,
): GateResult {
  if (screening === null || screening.observedConditions.length === 0) return PASS;

  const observed = new Set<ObservedCondition>(screening.observedConditions);
  const conflicting = lineItems.filter(
    (i) => i.relatedCondition !== null && observed.has(i.relatedCondition),
  );

  if (conflicting.length === 0) return PASS;
  if (conditionAcknowledgedAt !== null) return PASS;

  return fail({
    code: 'condition_not_acknowledged',
    message:
      `${conflicting.length} line item(s) would cover a condition recorded in the screening: ` +
      conflicting.map((i) => `"${i.description}"`).join(', ') +
      '. Cosmetic work must not conceal a condition that should be disclosed to buyers.',
    fix:
      'Either remove those items and refer the condition out, or record the customer\u2019s written ' +
      'acknowledgement that the work does not address it.',
  });
}

/* ------------------------------------------------------------------ *
 * C4 — same-project lookback
 * ------------------------------------------------------------------ */

export function checkSameProjectLookback(
  priorProjects: readonly PriorProjectSnapshot[],
  sameProjectDecision: 'same' | 'separate' | null,
  now: Date,
): GateResult {
  const cutoff = now.getTime() - COMPLIANCE.sameProjectLookbackDays * 86_400_000;
  const recent = priorProjects.filter((p) => p.createdAt.getTime() >= cutoff);

  if (recent.length === 0) return PASS;
  if (sameProjectDecision !== null) return PASS;

  return fail({
    code: 'same_project_undecided',
    message:
      `This property has ${recent.length} project(s) in the last ` +
      `${COMPLIANCE.sameProjectLookbackDays} days (${recent.map((p) => p.reference).join(', ')}). ` +
      'CSLB counts the total value of a project, not of an individual invoice.',
    fix:
      'Record whether this is the same project as the earlier work — in which case the totals ' +
      'aggregate — or a genuinely separate one.',
  });
}

/* ------------------------------------------------------------------ *
 * Composed gates
 * ------------------------------------------------------------------ */

export interface EstimateSendContext {
  readonly property: PropertySnapshot;
  readonly screening: ScreeningSnapshot | null;
  readonly lineItems: readonly LineItemSnapshot[];
  readonly aggregate: AggregateParts;
  readonly ceilingOverrideReason: string | null;
  readonly conditionAcknowledgedAt: Date | null;
  readonly priorProjects: readonly PriorProjectSnapshot[];
  readonly sameProjectDecision: 'same' | 'separate' | null;
  readonly now: Date;
}

/** Everything that must hold before an estimate may leave the building. */
export function checkEstimateSendable(ctx: EstimateSendContext): GateResult {
  const aggregate = computeProjectAggregate(ctx.aggregate);
  return combine(
    checkPermitScreening(ctx.screening),
    checkLeadPaint(ctx.property, ctx.screening, ctx.lineItems),
    checkObservedConditions(ctx.screening, ctx.lineItems, ctx.conditionAcknowledgedAt),
    checkCeiling(aggregate, ctx.ceilingOverrideReason),
    checkSameProjectLookback(ctx.priorProjects, ctx.sameProjectDecision, ctx.now),
  );
}

export interface ProjectScheduleContext {
  readonly property: PropertySnapshot;
  readonly screening: ScreeningSnapshot | null;
  readonly hasApprovalForSentVersion: boolean;
}

/** project: approved -> scheduled */
export function checkProjectSchedulable(ctx: ProjectScheduleContext): GateResult {
  const failures: GateFailure[] = [];

  if (!ctx.hasApprovalForSentVersion) {
    failures.push({
      code: 'no_approval',
      message: 'No customer approval is recorded against a sent estimate version.',
      fix: 'Wait for the customer to approve, or record an approval received another way.',
    });
  }

  if (!COMPLIANCE.insuranceBound) {
    failures.push({
      code: 'insurance_not_bound',
      message: 'General liability insurance is not marked as bound.',
      fix: 'Bind coverage and complete that item on the launch checklist before any site visit.',
    });
  }

  if (ctx.property.builtPre1978 && ctx.screening?.renovateRightAckAt == null) {
    failures.push({
      code: 'renovate_right_not_acknowledged',
      message:
        'This pre-1978 property has no recorded acknowledgement of the EPA "Renovate Right" pamphlet.',
      fix: 'Deliver the pamphlet and record the acknowledgement before scheduling.',
    });
  }

  return failures.length === 0 ? PASS : fail(...failures);
}

/** job: scheduled -> in_progress (D3) */
export function checkJobStartable(beforePhotoCount: number): GateResult {
  if (beforePhotoCount > 0) return PASS;
  return fail({
    code: 'no_before_photos',
    message: 'No before photos have been recorded for this visit.',
    fix: 'Photograph existing conditions before starting work.',
  });
}

/** job: * -> completed */
export function checkJobCompletable(afterPhotoCount: number, completionNotes: string): GateResult {
  const failures: GateFailure[] = [];
  if (afterPhotoCount === 0) {
    failures.push({
      code: 'no_after_photos',
      message: 'No after photos have been recorded for this visit.',
      fix: 'Photograph the completed work.',
    });
  }
  if (completionNotes.trim().length === 0) {
    failures.push({
      code: 'no_completion_notes',
      message: 'Completion notes are empty.',
      fix: 'Record what was done, and anything that needs a specialist.',
    });
  }
  return failures.length === 0 ? PASS : fail(...failures);
}

/** invoice: draft -> sent (A4) */
export function checkInvoiceSendable(
  invoiceTotal: Cents,
  approvedProjectTotal: Cents,
  jobCompleted: boolean,
): GateResult {
  const failures: GateFailure[] = [];

  if (!jobCompleted) {
    failures.push({
      code: 'job_not_completed',
      message: 'The visit is not marked complete.',
      fix: 'Complete the visit before invoicing.',
    });
  }

  if (invoiceTotal > approvedProjectTotal) {
    failures.push({
      code: 'invoice_exceeds_approved',
      message:
        `Invoice total ${formatUsd(invoiceTotal)} exceeds the approved project total ` +
        `${formatUsd(approvedProjectTotal)}.`,
      fix: 'Raise an approved change order for the difference, or reduce the invoice.',
    });
  }

  return failures.length === 0 ? PASS : fail(...failures);
}
