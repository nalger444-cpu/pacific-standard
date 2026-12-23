/**
 * State machines (docs/02-data-model.md).
 *
 * Declared once here and applied through `transition()` in lib/domain/apply.ts,
 * which validates legality, writes the entity, and appends to activity_log inside
 * one transaction. Illegal transitions throw rather than silently no-op.
 *
 * The maps are typed as exhaustive records, so adding a status to an enum
 * without adding its outgoing edges fails `tsc`, not production.
 */

import type {
  EstimateStatus,
  InvoiceStatus,
  JobStatus,
  LeadStatus,
  ProjectStatus,
} from './enums';

export interface StatusByEntity {
  readonly lead: LeadStatus;
  readonly project: ProjectStatus;
  readonly estimate: EstimateStatus;
  readonly job: JobStatus;
  readonly invoice: InvoiceStatus;
}

export type EntityKind = keyof StatusByEntity;

type TransitionMap<E extends EntityKind> = Readonly<
  Record<StatusByEntity[E], readonly StatusByEntity[E][]>
>;

const LEAD_TRANSITIONS: TransitionMap<'lead'> = {
  new: ['reviewing', 'out_of_area', 'spam'],
  reviewing: ['needs_information', 'estimate_sent', 'lost', 'spam'],
  needs_information: ['reviewing', 'estimate_sent', 'lost'],
  estimate_sent: ['won', 'lost'],
  won: [],
  lost: [],
  spam: [],
  out_of_area: [],
};

const PROJECT_TRANSITIONS: TransitionMap<'project'> = {
  intake: ['screening', 'canceled'],
  screening: ['estimating', 'referred_out', 'canceled'],
  // Back to screening when scope changes materially and must be re-screened.
  estimating: ['awaiting_approval', 'screening', 'canceled'],
  // Back to estimating when the customer declines and a revision is issued.
  awaiting_approval: ['approved', 'estimating', 'canceled'],
  approved: ['scheduled', 'canceled'],
  // Back to approved if a scheduled visit is canceled but the project lives on.
  scheduled: ['in_progress', 'approved', 'canceled'],
  // Back to scheduled for a second visit on the same punch list.
  in_progress: ['completed', 'scheduled', 'canceled'],
  completed: [],
  canceled: [],
  referred_out: [],
};

const ESTIMATE_TRANSITIONS: TransitionMap<'estimate'> = {
  draft: ['sent'],
  sent: ['viewed', 'approved', 'declined', 'expired', 'superseded'],
  viewed: ['approved', 'declined', 'expired', 'superseded'],
  // Terminal: additions after approval go through change_orders (A4), never by
  // mutating an approved estimate.
  approved: [],
  declined: ['superseded'],
  expired: ['superseded'],
  superseded: [],
};

const JOB_TRANSITIONS: TransitionMap<'job'> = {
  scheduled: ['in_progress', 'canceled', 'no_access'],
  in_progress: ['completed', 'awaiting_customer', 'canceled'],
  awaiting_customer: ['in_progress', 'canceled'],
  completed: [],
  canceled: [],
  // Nobody home is a reschedule, not a dead end.
  no_access: ['scheduled', 'canceled'],
};

const INVOICE_TRANSITIONS: TransitionMap<'invoice'> = {
  draft: ['sent', 'void'],
  sent: ['paid', 'partially_paid', 'overdue', 'void'],
  partially_paid: ['paid', 'overdue', 'void'],
  overdue: ['paid', 'partially_paid', 'void'],
  paid: ['refunded'],
  void: [],
  refunded: [],
};

export const TRANSITIONS: { readonly [E in EntityKind]: TransitionMap<E> } = {
  lead: LEAD_TRANSITIONS,
  project: PROJECT_TRANSITIONS,
  estimate: ESTIMATE_TRANSITIONS,
  job: JOB_TRANSITIONS,
  invoice: INVOICE_TRANSITIONS,
};

export class TransitionError extends Error {
  readonly entity: EntityKind;
  readonly from: string;
  readonly to: string;

  constructor(entity: EntityKind, from: string, to: string, detail?: string) {
    super(
      `illegal ${entity} transition: ${from} -> ${to}` + (detail === undefined ? '' : ` (${detail})`),
    );
    this.name = 'TransitionError';
    this.entity = entity;
    this.from = from;
    this.to = to;
  }
}

/** Legal outgoing statuses from `from`. */
export function allowedTransitions<E extends EntityKind>(
  entity: E,
  from: StatusByEntity[E],
): readonly StatusByEntity[E][] {
  const map = TRANSITIONS[entity] as TransitionMap<E>;
  return map[from];
}

export function canTransition<E extends EntityKind>(
  entity: E,
  from: StatusByEntity[E],
  to: StatusByEntity[E],
): boolean {
  return allowedTransitions(entity, from).includes(to);
}

/** A status with no outgoing edges. */
export function isTerminal<E extends EntityKind>(entity: E, status: StatusByEntity[E]): boolean {
  return allowedTransitions(entity, status).length === 0;
}

export function assertTransition<E extends EntityKind>(
  entity: E,
  from: StatusByEntity[E],
  to: StatusByEntity[E],
): void {
  if (from === to) {
    throw new TransitionError(entity, from, to, 'no-op transitions are not recorded');
  }
  if (!canTransition(entity, from, to)) {
    const allowed = allowedTransitions(entity, from);
    throw new TransitionError(
      entity,
      from,
      to,
      allowed.length === 0 ? `${from} is terminal` : `allowed: ${allowed.join(', ')}`,
    );
  }
}
