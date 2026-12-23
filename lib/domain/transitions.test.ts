import { describe, expect, it } from 'vitest';
import {
  allowedTransitions,
  assertTransition,
  canTransition,
  isTerminal,
  TRANSITIONS,
  TransitionError,
  type EntityKind,
} from './transitions';
import {
  ESTIMATE_STATUS,
  INVOICE_STATUS,
  JOB_STATUS,
  LEAD_STATUS,
  PROJECT_STATUS,
} from './enums';

const ALL_STATUSES: Record<EntityKind, readonly string[]> = {
  lead: LEAD_STATUS,
  project: PROJECT_STATUS,
  estimate: ESTIMATE_STATUS,
  job: JOB_STATUS,
  invoice: INVOICE_STATUS,
};

const ENTITIES = Object.keys(ALL_STATUSES) as EntityKind[];

describe('transition maps are well formed', () => {
  it.each(ENTITIES)('%s declares an entry for every status', (entity) => {
    const map = TRANSITIONS[entity] as Record<string, readonly string[]>;
    expect(Object.keys(map).sort()).toEqual([...ALL_STATUSES[entity]!].sort());
  });

  it.each(ENTITIES)('%s only targets statuses that exist', (entity) => {
    const map = TRANSITIONS[entity] as Record<string, readonly string[]>;
    const valid = new Set(ALL_STATUSES[entity]);
    for (const [from, targets] of Object.entries(map)) {
      for (const to of targets) {
        expect(valid.has(to), `${entity}: ${from} -> ${to} targets an unknown status`).toBe(true);
      }
    }
  });

  it.each(ENTITIES)('%s never declares a self-transition', (entity) => {
    const map = TRANSITIONS[entity] as Record<string, readonly string[]>;
    for (const [from, targets] of Object.entries(map)) {
      expect(targets, `${entity}: ${from} -> ${from}`).not.toContain(from);
    }
  });

  it.each(ENTITIES)('%s has no duplicate edges', (entity) => {
    const map = TRANSITIONS[entity] as Record<string, readonly string[]>;
    for (const [from, targets] of Object.entries(map)) {
      expect(new Set(targets).size, `${entity}: duplicate edge from ${from}`).toBe(targets.length);
    }
  });
});

/**
 * Phase 0 exit criterion: every illegal transition is rejected.
 * This walks the complete cross product of statuses for every entity.
 */
describe('every illegal transition is rejected', () => {
  it.each(ENTITIES)('%s', (entity) => {
    const statuses = ALL_STATUSES[entity]!;
    let legal = 0;
    let illegal = 0;

    for (const from of statuses) {
      const allowed = new Set(allowedTransitions(entity, from as never));
      for (const to of statuses) {
        const shouldBeLegal = from !== to && allowed.has(to as never);

        expect(canTransition(entity, from as never, to as never)).toBe(allowed.has(to as never));

        if (shouldBeLegal) {
          legal += 1;
          expect(() => assertTransition(entity, from as never, to as never)).not.toThrow();
        } else {
          illegal += 1;
          expect(
            () => assertTransition(entity, from as never, to as never),
            `${entity}: ${from} -> ${to} should be rejected`,
          ).toThrow(TransitionError);
        }
      }
    }

    // Sanity: the cross product was actually walked.
    expect(legal + illegal).toBe(statuses.length ** 2);
    expect(legal).toBeGreaterThan(0);
    expect(illegal).toBeGreaterThan(0);
  });
});

describe('self-transitions', () => {
  it('are rejected as no-ops, even from a status with outgoing edges', () => {
    expect(() => assertTransition('project', 'intake', 'intake')).toThrow(/no-op/);
  });
});

describe('terminal states', () => {
  it.each([
    ['project', 'completed'],
    ['project', 'canceled'],
    ['project', 'referred_out'],
    ['estimate', 'approved'],
    ['estimate', 'superseded'],
    ['job', 'completed'],
    ['invoice', 'void'],
    ['invoice', 'refunded'],
    ['lead', 'won'],
  ] as const)('%s/%s is terminal', (entity, status) => {
    expect(isTerminal(entity, status as never)).toBe(true);
    expect(allowedTransitions(entity, status as never)).toHaveLength(0);
  });

  it('an approved estimate cannot be reopened — additions go through change orders', () => {
    for (const to of ESTIMATE_STATUS) {
      expect(() => assertTransition('estimate', 'approved', to)).toThrow(TransitionError);
    }
  });
});

describe('specific rules from docs/02', () => {
  it('an estimate must be sent before it can be approved', () => {
    expect(() => assertTransition('estimate', 'draft', 'approved')).toThrow(TransitionError);
    expect(() => assertTransition('estimate', 'sent', 'approved')).not.toThrow();
    expect(() => assertTransition('estimate', 'viewed', 'approved')).not.toThrow();
  });

  it('a job with no access can be rescheduled rather than dying', () => {
    expect(canTransition('job', 'no_access', 'scheduled')).toBe(true);
  });

  it('a project can return to screening when scope changes materially', () => {
    expect(canTransition('project', 'estimating', 'screening')).toBe(true);
  });

  it('a project can take a second visit on the same punch list', () => {
    expect(canTransition('project', 'in_progress', 'scheduled')).toBe(true);
  });

  it('a paid invoice can only be refunded', () => {
    expect(allowedTransitions('invoice', 'paid')).toEqual(['refunded']);
  });

  it('TransitionError carries structured context', () => {
    try {
      assertTransition('job', 'completed', 'in_progress');
      expect.unreachable('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(TransitionError);
      const e = error as TransitionError;
      expect(e.entity).toBe('job');
      expect(e.from).toBe('completed');
      expect(e.to).toBe('in_progress');
      expect(e.message).toContain('terminal');
    }
  });
});
