import { describe, expect, it } from 'vitest';
import { COMPLIANCE } from '@/config/compliance';
import { cents, ZERO } from './money';
import {
  assertGate,
  ceilingHeadroom,
  ceilingStatus,
  checkCeiling,
  checkEstimateSendable,
  checkInvoiceSendable,
  checkJobCompletable,
  checkJobStartable,
  checkLeadPaint,
  checkObservedConditions,
  checkPermitScreening,
  checkProjectSchedulable,
  checkSameProjectLookback,
  combine,
  ComplianceError,
  computeProjectAggregate,
  fail,
  PASS,
  type AggregateParts,
  type EstimateSendContext,
  type LineItemSnapshot,
  type ScreeningSnapshot,
} from './gates';

const NOW = new Date('2027-03-15T17:00:00Z');

const emptyAggregate: AggregateParts = {
  laborCents: ZERO,
  materialsCents: ZERO,
  travelFeeCents: ZERO,
  addOnsCents: ZERO,
  taxCents: ZERO,
  discountCents: ZERO,
  approvedChangeOrdersCents: ZERO,
};

function aggregate(parts: Partial<AggregateParts>): AggregateParts {
  return { ...emptyAggregate, ...parts };
}

const cleanScreening: ScreeningSnapshot = {
  screenedAt: NOW,
  permitRequired: 'no',
  leadPaintPosture: 'not_applicable_post_1978',
  observedConditions: [],
  disturbedAreaByRoom: {},
  involvesSanding: false,
  hepaContainmentDocumented: false,
  renovateRightAckAt: null,
};

function lineItem(overrides: Partial<LineItemSnapshot> = {}): LineItemSnapshot {
  return {
    description: 'Fill nail holes, primary bedroom',
    kind: 'labor',
    totalCents: cents(15_000),
    roomLabel: 'Primary bedroom',
    disturbedAreaSqft: null,
    involvesSanding: false,
    relatedCondition: null,
    ...overrides,
  };
}

/* ------------------------------------------------------------------ */

describe('combine', () => {
  it('passes when every result passes', () => {
    expect(combine(PASS, PASS)).toEqual(PASS);
    expect(combine()).toEqual(PASS);
  });

  it('collects every failure rather than short-circuiting', () => {
    const a = fail({ code: 'a', message: 'm', fix: 'f' });
    const b = fail({ code: 'b', message: 'm', fix: 'f' });
    const result = combine(a, PASS, b);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures.map((f) => f.code)).toEqual(['a', 'b']);
  });
});

describe('assertGate', () => {
  it('throws ComplianceError carrying the failures', () => {
    const result = fail({ code: 'x', message: 'm', fix: 'f' });
    expect(() => assertGate(result)).toThrow(ComplianceError);
    try {
      assertGate(result);
    } catch (e) {
      expect((e as ComplianceError).failures[0]?.code).toBe('x');
    }
  });

  it('does nothing on pass', () => {
    expect(() => assertGate(PASS)).not.toThrow();
  });
});

/* ------------------------------------------------------------------ *
 * C2 / C3 — the aggregate and the ceiling
 * ------------------------------------------------------------------ */

describe('computeProjectAggregate', () => {
  it('includes labor, materials, travel, add-ons, tax and change orders', () => {
    const total = computeProjectAggregate(
      aggregate({
        laborCents: cents(50_000),
        materialsCents: cents(9_000),
        travelFeeCents: cents(4_900),
        addOnsCents: cents(15_000),
        taxCents: cents(800),
        approvedChangeOrdersCents: cents(10_000),
      }),
    );
    expect(total).toBe(89_700);
  });

  it('subtracts a discount', () => {
    expect(
      computeProjectAggregate(aggregate({ laborCents: cents(50_000), discountCents: cents(5_000) })),
    ).toBe(45_000);
  });

  it('never returns a negative aggregate', () => {
    expect(
      computeProjectAggregate(aggregate({ laborCents: cents(100), discountCents: cents(9_999) })),
    ).toBe(0);
  });
});

describe('checkCeiling — the blueprint worked example', () => {
  /**
   * docs/03 §1: a $699 package + $90 materials + $50 travel + one $150 add-on
   * is $989 — eleven dollars of headroom. One more add-on crosses the line.
   */
  const blueprintCase = aggregate({
    laborCents: cents(69_900),
    materialsCents: cents(9_000),
    travelFeeCents: cents(5_000),
    addOnsCents: cents(15_000),
  });

  it('allows the $989 case but flags it as a warning', () => {
    const total = computeProjectAggregate(blueprintCase);
    expect(total).toBe(98_900);
    expect(checkCeiling(total, null)).toEqual(PASS);
    expect(ceilingStatus(total)).toBe('warning');
    expect(ceilingHeadroom(total)).toBe(1_100);
  });

  it('blocks when a second add-on crosses $1,000', () => {
    const total = computeProjectAggregate({
      ...blueprintCase,
      addOnsCents: cents(30_000),
    });
    expect(total).toBe(113_900);
    const result = checkCeiling(total, null);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures[0]?.code).toBe('ceiling_exceeded');
    expect(ceilingStatus(total)).toBe('exceeded');
  });
});

describe('checkCeiling — boundary', () => {
  it('passes at one cent under the statutory figure', () => {
    expect(checkCeiling(cents(99_999), null)).toEqual(PASS);
    expect(ceilingStatus(cents(99_999))).toBe('warning');
  });

  it('blocks at exactly $1,000 — the statute requires strictly less', () => {
    const result = checkCeiling(cents(100_000), null);
    expect(result.ok).toBe(false);
    expect(ceilingStatus(cents(100_000))).toBe('exceeded');
  });

  it('reports ok below the warning threshold', () => {
    expect(ceilingStatus(cents(COMPLIANCE.ceilingWarningCents - 1))).toBe('ok');
  });

  it('accepts an override only with a substantive written reason', () => {
    const over = cents(120_000);
    expect(checkCeiling(over, null).ok).toBe(false);
    expect(checkCeiling(over, 'too big').ok).toBe(false);
    expect(checkCeiling(over, '   ').ok).toBe(false);
    expect(
      checkCeiling(over, 'Confirmed with CSLB that this is two separate projects on 2027-03-14.').ok,
    ).toBe(true);
  });

  it('headroom reaches zero rather than going negative', () => {
    expect(ceilingHeadroom(cents(150_000))).toBe(0);
  });
});

/* ------------------------------------------------------------------ *
 * C5 — permit screening
 * ------------------------------------------------------------------ */

describe('checkPermitScreening', () => {
  it('fails when no screening exists at all', () => {
    const result = checkPermitScreening(null);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures[0]?.code).toBe('screening_missing');
  });

  it('passes when a permit is confirmed not required', () => {
    expect(checkPermitScreening(cleanScreening)).toEqual(PASS);
  });

  it.each([
    ['yes', 'permit_required'],
    ['unknown', 'permit_unknown'],
  ] as const)('blocks when permitRequired is %s', (permitRequired, code) => {
    const result = checkPermitScreening({ ...cleanScreening, permitRequired });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures[0]?.code).toBe(code);
  });
});

/* ------------------------------------------------------------------ *
 * L4 / L5 — pre-1978 lead paint
 * ------------------------------------------------------------------ */

describe('checkLeadPaint', () => {
  const post1978 = { yearBuilt: 1992, builtPre1978: false };
  const pre1978 = { yearBuilt: 1974, builtPre1978: true };
  const unknownYear = { yearBuilt: null, builtPre1978: true };

  it('is not applicable to a post-1978 property', () => {
    expect(checkLeadPaint(post1978, null, [])).toEqual(PASS);
  });

  it('treats an unknown year built as pre-1978', () => {
    const result = checkLeadPaint(unknownYear, null, []);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures[0]?.code).toBe('lead_screening_missing');
  });

  it('blocks an unknown posture on a pre-1978 property', () => {
    const result = checkLeadPaint(
      pre1978,
      { ...cleanScreening, leadPaintPosture: 'unknown' },
      [],
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures.map((f) => f.code)).toContain('lead_posture_unknown');
  });

  it('passes under the 6 sq ft per-room interior limit', () => {
    expect(
      checkLeadPaint(
        pre1978,
        {
          ...cleanScreening,
          leadPaintPosture: 'under_minor_threshold',
          disturbedAreaByRoom: { 'Primary bedroom': 4, Hallway: 6 },
        },
        [lineItem({ disturbedAreaSqft: 4 })],
      ),
    ).toEqual(PASS);
  });

  it('blocks a room over the 6 sq ft limit, naming the room', () => {
    const result = checkLeadPaint(
      pre1978,
      {
        ...cleanScreening,
        leadPaintPosture: 'under_minor_threshold',
        disturbedAreaByRoom: { 'Primary bedroom': 4, 'Living room': 9.5 },
      },
      [],
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failures.map((f) => f.code)).toContain('rrp_area_exceeded');
      expect(result.failures.some((f) => f.message.includes('Living room'))).toBe(true);
      // The compliant room is not reported.
      expect(result.failures.some((f) => f.message.includes('Primary bedroom'))).toBe(false);
    }
  });

  it('blocks sanding without documented HEPA containment regardless of area', () => {
    const result = checkLeadPaint(
      pre1978,
      {
        ...cleanScreening,
        leadPaintPosture: 'under_minor_threshold',
        disturbedAreaByRoom: { Hallway: 1 },
        involvesSanding: true,
        hepaContainmentDocumented: false,
      },
      [lineItem({ involvesSanding: true, disturbedAreaSqft: 1 })],
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failures.map((f) => f.code)).toContain('prohibited_practice_sanding');
    }
  });

  it('allows sanding once HEPA containment is documented', () => {
    expect(
      checkLeadPaint(
        pre1978,
        {
          ...cleanScreening,
          leadPaintPosture: 'under_minor_threshold',
          disturbedAreaByRoom: { Hallway: 1 },
          involvesSanding: true,
          hepaContainmentDocumented: true,
        },
        [lineItem({ involvesSanding: true })],
      ),
    ).toEqual(PASS);
  });

  it('blocks surface-disturbing items once the project is marked RRP-referred', () => {
    const result = checkLeadPaint(
      pre1978,
      { ...cleanScreening, leadPaintPosture: 'rrp_required_referred' },
      [lineItem({ disturbedAreaSqft: 3 })],
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failures.map((f) => f.code)).toContain('rrp_required_but_items_present');
    }
  });

  it('allows an RRP-referred project with no disturbing items left', () => {
    expect(
      checkLeadPaint(
        pre1978,
        { ...cleanScreening, leadPaintPosture: 'rrp_required_referred' },
        [lineItem({ kind: 'labor', disturbedAreaSqft: null, involvesSanding: false })],
      ),
    ).toEqual(PASS);
  });
});

/* ------------------------------------------------------------------ *
 * D2 — observed conditions
 * ------------------------------------------------------------------ */

describe('checkObservedConditions', () => {
  it('passes when nothing was observed', () => {
    expect(checkObservedConditions(cleanScreening, [lineItem()], null)).toEqual(PASS);
  });

  it('passes when observed conditions touch no line item', () => {
    expect(
      checkObservedConditions(
        { ...cleanScreening, observedConditions: ['water_staining'] },
        [lineItem({ relatedCondition: null })],
        null,
      ),
    ).toEqual(PASS);
  });

  it('blocks painting over an observed condition', () => {
    const result = checkObservedConditions(
      { ...cleanScreening, observedConditions: ['water_staining'] },
      [
        lineItem({ description: 'Touch up ceiling stain, hallway', relatedCondition: 'water_staining' }),
        lineItem(),
      ],
      null,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failures[0]?.code).toBe('condition_not_acknowledged');
      expect(result.failures[0]?.message).toContain('Touch up ceiling stain');
    }
  });

  it('allows it once a written acknowledgement is recorded', () => {
    expect(
      checkObservedConditions(
        { ...cleanScreening, observedConditions: ['water_staining'] },
        [lineItem({ relatedCondition: 'water_staining' })],
        NOW,
      ),
    ).toEqual(PASS);
  });
});

/* ------------------------------------------------------------------ *
 * C4 — same-project lookback
 * ------------------------------------------------------------------ */

describe('checkSameProjectLookback', () => {
  const recent = {
    id: 'p1',
    reference: 'PS-2027-0012',
    createdAt: new Date('2027-02-20T00:00:00Z'),
    aggregateCents: cents(60_000),
  };
  const old = { ...recent, id: 'p2', reference: 'PS-2026-0003', createdAt: new Date('2026-01-01T00:00:00Z') };

  it('passes when the property has no history', () => {
    expect(checkSameProjectLookback([], null, NOW)).toEqual(PASS);
  });

  it('ignores projects outside the lookback window', () => {
    expect(checkSameProjectLookback([old], null, NOW)).toEqual(PASS);
  });

  it('forces a decision when a recent project exists, naming it', () => {
    const result = checkSameProjectLookback([recent], null, NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failures[0]?.code).toBe('same_project_undecided');
      expect(result.failures[0]?.message).toContain('PS-2027-0012');
    }
  });

  it.each(['same', 'separate'] as const)('passes once recorded as %s', (decision) => {
    expect(checkSameProjectLookback([recent], decision, NOW)).toEqual(PASS);
  });
});

/* ------------------------------------------------------------------ *
 * Job and invoice gates
 * ------------------------------------------------------------------ */

describe('job gates', () => {
  it('cannot start without a before photo (D3)', () => {
    expect(checkJobStartable(0).ok).toBe(false);
    expect(checkJobStartable(1)).toEqual(PASS);
  });

  it('cannot complete without an after photo and notes', () => {
    const none = checkJobCompletable(0, '');
    expect(none.ok).toBe(false);
    if (!none.ok) {
      expect(none.failures.map((f) => f.code)).toEqual(['no_after_photos', 'no_completion_notes']);
    }
    expect(checkJobCompletable(0, 'Filled and touched up.').ok).toBe(false);
    expect(checkJobCompletable(2, '   ').ok).toBe(false);
    expect(checkJobCompletable(2, 'Filled and touched up.')).toEqual(PASS);
  });
});

describe('checkInvoiceSendable', () => {
  it('requires the visit to be complete', () => {
    const result = checkInvoiceSendable(cents(50_000), cents(60_000), false);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures.map((f) => f.code)).toContain('job_not_completed');
  });

  it('blocks an invoice above the approved project total', () => {
    const result = checkInvoiceSendable(cents(70_000), cents(60_000), true);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures.map((f) => f.code)).toContain('invoice_exceeds_approved');
  });

  it('allows an invoice at or below the approved total', () => {
    expect(checkInvoiceSendable(cents(60_000), cents(60_000), true)).toEqual(PASS);
    expect(checkInvoiceSendable(cents(55_000), cents(60_000), true)).toEqual(PASS);
  });
});

/* ------------------------------------------------------------------ *
 * Composed gates
 * ------------------------------------------------------------------ */

describe('checkProjectSchedulable', () => {
  it('requires an approval, bound insurance, and pre-1978 acknowledgement', () => {
    const result = checkProjectSchedulable({
      property: { yearBuilt: 1974, builtPre1978: true },
      screening: cleanScreening,
      hasApprovalForSentVersion: false,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failures.map((f) => f.code)).toEqual([
        'no_approval',
        // insurance_not_bound is expected while COMPLIANCE.insuranceBound is false
        'insurance_not_bound',
        'renovate_right_not_acknowledged',
      ]);
    }
  });

  it('still blocks on insurance even when everything else is in order', () => {
    const result = checkProjectSchedulable({
      property: { yearBuilt: 1992, builtPre1978: false },
      screening: cleanScreening,
      hasApprovalForSentVersion: true,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failures.map((f) => f.code)).toEqual(['insurance_not_bound']);
  });
});

describe('checkEstimateSendable', () => {
  function context(overrides: Partial<EstimateSendContext> = {}): EstimateSendContext {
    return {
      property: { yearBuilt: 1992, builtPre1978: false },
      screening: cleanScreening,
      lineItems: [lineItem()],
      aggregate: aggregate({ laborCents: cents(29_900) }),
      ceilingOverrideReason: null,
      conditionAcknowledgedAt: null,
      priorProjects: [],
      sameProjectDecision: null,
      now: NOW,
      ...overrides,
    };
  }

  it('passes for a clean, in-scope project', () => {
    expect(checkEstimateSendable(context())).toEqual(PASS);
  });

  it('reports every reason at once rather than one at a time', () => {
    const result = checkEstimateSendable(
      context({
        property: { yearBuilt: 1960, builtPre1978: true },
        screening: {
          ...cleanScreening,
          permitRequired: 'unknown',
          leadPaintPosture: 'unknown',
          observedConditions: ['suspected_mold'],
        },
        lineItems: [lineItem({ relatedCondition: 'suspected_mold' })],
        aggregate: aggregate({ laborCents: cents(150_000) }),
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failures.map((f) => f.code).sort()).toEqual([
        'ceiling_exceeded',
        'condition_not_acknowledged',
        'lead_posture_unknown',
        'permit_unknown',
      ]);
      // Every failure must tell the operator what to do about it.
      for (const f of result.failures) expect(f.fix.length).toBeGreaterThan(10);
    }
  });
});
