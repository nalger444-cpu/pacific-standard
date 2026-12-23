/**
 * Closed sets with legal meaning (docs/02-data-model.md). These mirror the
 * Postgres enums exactly; the Drizzle schema derives its enums from these arrays
 * so the two can never drift.
 */

export const LEAD_STATUS = [
  'new',
  'reviewing',
  'needs_information',
  'out_of_area',
  'estimate_sent',
  'won',
  'lost',
  'spam',
] as const;

export const PROJECT_STATUS = [
  'intake',
  'screening',
  'estimating',
  'awaiting_approval',
  'approved',
  'scheduled',
  'in_progress',
  'completed',
  'canceled',
  'referred_out',
] as const;

export const ESTIMATE_STATUS = [
  'draft',
  'sent',
  'viewed',
  'approved',
  'declined',
  'expired',
  'superseded',
] as const;

export const JOB_STATUS = [
  'scheduled',
  'in_progress',
  'awaiting_customer',
  'completed',
  'canceled',
  'no_access',
] as const;

export const INVOICE_STATUS = [
  'draft',
  'sent',
  'paid',
  'partially_paid',
  'overdue',
  'void',
  'refunded',
] as const;

export const CUSTOMER_TYPE = [
  'homeowner',
  'agent',
  'property_manager',
  'investor',
  'other',
] as const;

export const LEAD_SOURCE = [
  'website',
  'agent_referral',
  'phone',
  'repeat_customer',
  'partner',
  'other',
] as const;

export const EXEMPTION_BASIS = [
  'minor_work_under_threshold',
  'licensed',
  'referred_out',
  'not_applicable',
] as const;

export const PERMIT_REQUIRED = ['no', 'yes', 'unknown'] as const;

export const LEAD_PAINT_POSTURE = [
  'not_applicable_post_1978',
  'under_minor_threshold',
  'rrp_required_referred',
  'unknown',
] as const;

/**
 * The fixed disclosure checklist (D1). Checking any of these blocks related
 * line items and forces a refer-out or a written acknowledgement.
 */
export const OBSERVED_CONDITION = [
  'water_staining',
  'suspected_mold',
  'cracking_suggesting_movement',
  'pest_damage',
  'electrical_concern',
  'unknown_condition',
] as const;

export const LINE_ITEM_KIND = ['labor', 'material', 'travel', 'add_on'] as const;

export const JOB_PHOTO_PHASE = ['before', 'during', 'after'] as const;

export type LeadStatus = (typeof LEAD_STATUS)[number];
export type ProjectStatus = (typeof PROJECT_STATUS)[number];
export type EstimateStatus = (typeof ESTIMATE_STATUS)[number];
export type JobStatus = (typeof JOB_STATUS)[number];
export type InvoiceStatus = (typeof INVOICE_STATUS)[number];
export type CustomerType = (typeof CUSTOMER_TYPE)[number];
export type LeadSource = (typeof LEAD_SOURCE)[number];
export type ExemptionBasis = (typeof EXEMPTION_BASIS)[number];
export type PermitRequired = (typeof PERMIT_REQUIRED)[number];
export type LeadPaintPosture = (typeof LEAD_PAINT_POSTURE)[number];
export type ObservedCondition = (typeof OBSERVED_CONDITION)[number];
export type LineItemKind = (typeof LINE_ITEM_KIND)[number];
export type JobPhotoPhase = (typeof JOB_PHOTO_PHASE)[number];
