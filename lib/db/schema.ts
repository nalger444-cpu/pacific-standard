/**
 * Database schema (docs/02-data-model.md).
 *
 * Enums are derived from lib/domain/enums.ts so the Postgres types and the
 * TypeScript unions can never drift.
 *
 * Check constraints, RLS policies, and triggers that Drizzle cannot express are
 * in lib/db/migrations/0001_guards.sql, applied immediately after the generated
 * table migration. The guards are not optional extras — they are the second half
 * of the ceiling enforcement (C3) and the immutability rule (A1).
 */

import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import {
  CUSTOMER_TYPE,
  ESTIMATE_STATUS,
  EXEMPTION_BASIS,
  INVOICE_STATUS,
  JOB_PHOTO_PHASE,
  JOB_STATUS,
  LEAD_PAINT_POSTURE,
  LEAD_SOURCE,
  LEAD_STATUS,
  LINE_ITEM_KIND,
  PERMIT_REQUIRED,
  PROJECT_STATUS,
} from '@/lib/domain/enums';

/* ------------------------------------------------------------------ *
 * Enums
 * ------------------------------------------------------------------ */

export const leadStatus = pgEnum('lead_status', LEAD_STATUS);
export const projectStatus = pgEnum('project_status', PROJECT_STATUS);
export const estimateStatus = pgEnum('estimate_status', ESTIMATE_STATUS);
export const jobStatus = pgEnum('job_status', JOB_STATUS);
export const invoiceStatus = pgEnum('invoice_status', INVOICE_STATUS);
export const customerType = pgEnum('customer_type', CUSTOMER_TYPE);
export const leadSource = pgEnum('lead_source', LEAD_SOURCE);
export const exemptionBasis = pgEnum('exemption_basis', EXEMPTION_BASIS);
export const permitRequired = pgEnum('permit_required', PERMIT_REQUIRED);
export const leadPaintPosture = pgEnum('lead_paint_posture', LEAD_PAINT_POSTURE);
export const lineItemKind = pgEnum('line_item_kind', LINE_ITEM_KIND);
export const jobPhotoPhase = pgEnum('job_photo_phase', JOB_PHOTO_PHASE);
export const userRole = pgEnum('user_role', ['owner', 'staff']);
export const changeOrderStatus = pgEnum('change_order_status', [
  'draft',
  'sent',
  'approved',
  'declined',
]);
export const approvalDecision = pgEnum('approval_decision', ['approved', 'declined']);
export const actorKind = pgEnum('actor_kind', ['admin', 'customer_token', 'system']);
export const consentKind = pgEnum('consent_kind', ['contact', 'marketing', 'photo_use']);
export const emailStatus = pgEnum('email_status', ['queued', 'sent', 'failed', 'bounced']);

const createdAt = timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

/* ------------------------------------------------------------------ *
 * users — staff seam (C7)
 * ------------------------------------------------------------------ */

/**
 * Ships with exactly one `owner` row. `role` and jobs.assigned_user_id are
 * deliberate seams so that adding staff after licensure is additive rather than
 * a migration touching every table. No UI reads them while
 * COMPLIANCE.staffAccountsEnabled is false — employing anyone voids the
 * B&P §7048 exemption.
 */
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  role: userRole('role').notNull().default('owner'),
  disabledAt: timestamp('disabled_at', { withTimezone: true }),
  createdAt,
});

/* ------------------------------------------------------------------ *
 * leads
 * ------------------------------------------------------------------ */

export const leads = pgTable(
  'leads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    email: text('email'),
    phone: text('phone'),
    customerType: customerType('customer_type').notNull(),
    rawAddress: text('raw_address').notNull(),
    postalCode: text('postal_code').notNull(),
    inServiceArea: boolean('in_service_area').notNull(),
    /** Null is treated as pre-1978 throughout the domain layer (L2). */
    yearBuilt: integer('year_built'),
    requestedServices: text('requested_services').array().notNull().default(sql`'{}'`),
    description: text('description').notNull(),
    /** The inbox sort key — this business is deadline-driven, not arrival-driven. */
    deadline: date('deadline'),
    preferredContactMethod: text('preferred_contact_method'),
    propertyOccupied: text('property_occupied'),
    paintAvailable: text('paint_available'),
    accessNotes: text('access_notes'),
    status: leadStatus('status').notNull().default('new'),
    source: leadSource('source').notNull().default('website'),
    referralPartnerId: uuid('referral_partner_id'),
    consentAt: timestamp('consent_at', { withTimezone: true }).notNull(),
    privacyPolicyVersion: text('privacy_policy_version').notNull(),
    /** Retained for a bounded window then purged (docs/07). */
    submissionIp: text('submission_ip'),
    userAgent: text('user_agent'),
    convertedProjectId: uuid('converted_project_id'),
    internalNotes: text('internal_notes'),
    createdAt,
    updatedAt,
  },
  (t) => [index('leads_status_deadline_idx').on(t.status, t.deadline)],
);

export const leadPhotos = pgTable(
  'lead_photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => leads.id, { onDelete: 'cascade' }),
    storageKey: text('storage_key').notNull(),
    thumbKey: text('thumb_key'),
    originalFilename: text('original_filename').notNull(),
    /** Server-detected from magic bytes, never the client-supplied value (ADR-9). */
    contentType: text('content_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    width: integer('width'),
    height: integer('height'),
    checksumSha256: text('checksum_sha256').notNull(),
    exifStrippedAt: timestamp('exif_stripped_at', { withTimezone: true }),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('lead_photos_lead_idx').on(t.leadId)],
);

/* ------------------------------------------------------------------ *
 * customers and properties
 * ------------------------------------------------------------------ */

export const customers = pgTable('customers', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  email: text('email'),
  phone: text('phone'),
  customerType: customerType('customer_type').notNull(),
  company: text('company'),
  notes: text('notes'),
  /** Soft delete, so CCPA-style requests do not orphan project history. */
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  createdAt,
  updatedAt,
});

export const properties = pgTable(
  'properties',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    addressLine1: text('address_line_1').notNull(),
    addressLine2: text('address_line_2'),
    city: text('city').notNull(),
    state: text('state').notNull().default('CA'),
    postalCode: text('postal_code').notNull(),
    yearBuilt: integer('year_built'),
    /**
     * Derived, never hand-entered (L1). Unknown year is treated as pre-1978,
     * which is the conservative reading for EPA RRP.
     */
    builtPre1978: boolean('built_pre_1978').generatedAlwaysAs(
      sql`(year_built IS NULL OR year_built < 1978)`,
    ),
    accessNotes: text('access_notes'),
    occupancy: text('occupancy'),
    createdAt,
    updatedAt,
  },
  (t) => [index('properties_postal_code_idx').on(t.postalCode)],
);

/* ------------------------------------------------------------------ *
 * projects — the unit California regulates (ADR-2)
 * ------------------------------------------------------------------ */

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    propertyId: uuid('property_id')
      .notNull()
      .references(() => properties.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    originatingLeadId: uuid('originating_lead_id').references(() => leads.id, {
      onDelete: 'set null',
    }),
    reference: text('reference').notNull().unique(),
    title: text('title').notNull(),
    status: projectStatus('status').notNull().default('intake'),
    deadline: date('deadline'),
    /**
     * The running total of everything (C2): labour, materials, travel, add-ons,
     * tax, and approved change orders, less discount. Recomputed by trigger.
     */
    aggregatePriceCents: integer('aggregate_price_cents').notNull().default(0),
    exemptionBasis: exemptionBasis('exemption_basis')
      .notNull()
      .default('minor_work_under_threshold'),
    /** Presence is itself auditable — set only when a ceiling guard is overridden. */
    ceilingOverrideReason: text('ceiling_override_reason'),
    /** Explicit answer to "same project or separate?" (C4). */
    sameProjectDecision: text('same_project_decision'),
    conditionAcknowledgedAt: timestamp('condition_acknowledged_at', { withTimezone: true }),
    referralPartnerId: uuid('referral_partner_id'),
    referredOutTo: text('referred_out_to'),
    referredOutReason: text('referred_out_reason'),
    outcomeNotes: text('outcome_notes'),
    createdAt,
    updatedAt,
  },
  (t) => [
    index('projects_status_deadline_idx').on(t.status, t.deadline),
    index('projects_property_idx').on(t.propertyId),
  ],
);

/** Append-only; latest row wins. History survives mid-project scope changes. */
export const projectScreenings = pgTable(
  'project_screenings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    screenedAt: timestamp('screened_at', { withTimezone: true }).notNull().defaultNow(),
    screenedBy: uuid('screened_by').references(() => users.id, { onDelete: 'set null' }),
    permitRequired: permitRequired('permit_required').notNull(),
    leadPaintPosture: leadPaintPosture('lead_paint_posture').notNull(),
    observedConditions: text('observed_conditions').array().notNull().default(sql`'{}'`),
    /** { "Primary bedroom": 4, "Hallway": 6 } — square feet of painted surface. */
    disturbedAreaByRoom: jsonb('disturbed_area_by_room').notNull().default(sql`'{}'::jsonb`),
    involvesSanding: boolean('involves_sanding').notNull().default(false),
    hepaContainmentDocumented: boolean('hepa_containment_documented').notNull().default(false),
    renovateRightAckAt: timestamp('renovate_right_ack_at', { withTimezone: true }),
    notes: text('notes'),
  },
  (t) => [index('project_screenings_project_idx').on(t.projectId, t.screenedAt)],
);

/* ------------------------------------------------------------------ *
 * estimates (ADR-10)
 * ------------------------------------------------------------------ */

export const estimates = pgTable(
  'estimates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    number: text('number').notNull().unique(),
    status: estimateStatus('status').notNull().default('draft'),
    currentVersionId: uuid('current_version_id'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    viewedAt: timestamp('viewed_at', { withTimezone: true }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [index('estimates_project_idx').on(t.projectId)],
);

/** Frozen once sent. A BEFORE UPDATE trigger enforces it (0001_guards.sql). */
export const estimateVersions = pgTable(
  'estimate_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    estimateId: uuid('estimate_id')
      .notNull()
      .references(() => estimates.id, { onDelete: 'cascade' }),
    versionNo: integer('version_no').notNull(),
    laborCents: integer('labor_cents').notNull().default(0),
    materialsCents: integer('materials_cents').notNull().default(0),
    travelFeeCents: integer('travel_fee_cents').notNull().default(0),
    addOnsCents: integer('add_ons_cents').notNull().default(0),
    discountCents: integer('discount_cents').notNull().default(0),
    taxCents: integer('tax_cents').notNull().default(0),
    totalCents: integer('total_cents').notNull().default(0),
    scopeDescription: text('scope_description').notNull(),
    /** Structured, not prose (A3). */
    exclusions: text('exclusions').array().notNull().default(sql`'{}'`),
    assumptions: text('assumptions'),
    validUntil: date('valid_until'),
    termsVersion: text('terms_version').notNull(),
    frozenAt: timestamp('frozen_at', { withTimezone: true }),
    pdfStorageKey: text('pdf_storage_key'),
    createdAt,
  },
  (t) => [uniqueIndex('estimate_versions_estimate_no_idx').on(t.estimateId, t.versionNo)],
);

export const estimateLineItems = pgTable(
  'estimate_line_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    estimateVersionId: uuid('estimate_version_id')
      .notNull()
      .references(() => estimateVersions.id, { onDelete: 'cascade' }),
    sort: integer('sort').notNull().default(0),
    description: text('description').notNull(),
    roomLabel: text('room_label'),
    quantity: text('quantity').notNull().default('1'),
    unitPriceCents: integer('unit_price_cents').notNull(),
    totalCents: integer('total_cents').notNull(),
    kind: lineItemKind('kind').notNull(),
    /** Counted against the 6 sq ft per-room interior limit (L3). */
    disturbedAreaSqft: integer('disturbed_area_sqft'),
    involvesSanding: boolean('involves_sanding').notNull().default(false),
    /** Set when this item would touch a condition the screening observed (D2). */
    relatedCondition: text('related_condition'),
  },
  (t) => [index('estimate_line_items_version_idx').on(t.estimateVersionId, t.sort)],
);

/** Tokenized customer access (ADR-3). The token itself is never stored. */
export const estimateAccessTokens = pgTable(
  'estimate_access_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    estimateVersionId: uuid('estimate_version_id')
      .notNull()
      .references(() => estimateVersions.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    firstViewedAt: timestamp('first_viewed_at', { withTimezone: true }),
    viewCount: integer('view_count').notNull().default(0),
    lastIp: text('last_ip'),
    createdAt,
  },
  (t) => [index('estimate_access_tokens_version_idx').on(t.estimateVersionId)],
);

/** The evidence record (A2). */
export const approvals = pgTable('approvals', {
  id: uuid('id').primaryKey().defaultRandom(),
  estimateVersionId: uuid('estimate_version_id')
    .notNull()
    .references(() => estimateVersions.id, { onDelete: 'restrict' }),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'restrict' }),
  decision: approvalDecision('decision').notNull(),
  approvedAt: timestamp('approved_at', { withTimezone: true }).notNull().defaultNow(),
  approverName: text('approver_name').notNull(),
  approverEmail: text('approver_email'),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  termsVersion: text('terms_version').notNull(),
  /** Byte-exact answer to "what did the customer approve?" */
  scopeSnapshot: text('scope_snapshot').notNull(),
  pdfStorageKey: text('pdf_storage_key'),
  tokenId: uuid('token_id').references(() => estimateAccessTokens.id, { onDelete: 'set null' }),
  declineReason: text('decline_reason'),
});

/** First-class because it is the likeliest way a project crosses the ceiling (A4). */
export const changeOrders = pgTable(
  'change_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    number: text('number').notNull().unique(),
    description: text('description').notNull(),
    amountCents: integer('amount_cents').notNull(),
    status: changeOrderStatus('status').notNull().default('draft'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvalId: uuid('approval_id').references(() => approvals.id, { onDelete: 'set null' }),
    createdAt,
  },
  (t) => [index('change_orders_project_idx').on(t.projectId, t.status)],
);

/* ------------------------------------------------------------------ *
 * jobs — a scheduled visit
 * ------------------------------------------------------------------ */

export const jobs = pgTable(
  'jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    visitNo: integer('visit_no').notNull().default(1),
    scheduledStart: timestamp('scheduled_start', { withTimezone: true }),
    scheduledEnd: timestamp('scheduled_end', { withTimezone: true }),
    arrivedAt: timestamp('arrived_at', { withTimezone: true }),
    departedAt: timestamp('departed_at', { withTimezone: true }),
    status: jobStatus('status').notNull().default('scheduled'),
    approvedScopeSnapshot: text('approved_scope_snapshot'),
    completionNotes: text('completion_notes'),
    customerSignoffAt: timestamp('customer_signoff_at', { withTimezone: true }),
    customerSignoffName: text('customer_signoff_name'),
    googleCalendarEventId: text('google_calendar_event_id'),
    /** Seam only — unused while unlicensed (C7). */
    assignedUserId: uuid('assigned_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt,
    updatedAt,
  },
  (t) => [
    index('jobs_scheduled_start_idx').on(t.scheduledStart),
    uniqueIndex('jobs_project_visit_idx').on(t.projectId, t.visitNo),
  ],
);

export const jobPhotos = pgTable(
  'job_photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    phase: jobPhotoPhase('phase').notNull(),
    storageKey: text('storage_key').notNull(),
    thumbKey: text('thumb_key'),
    caption: text('caption'),
    checksumSha256: text('checksum_sha256').notNull(),
    exifStrippedAt: timestamp('exif_stripped_at', { withTimezone: true }),
    takenAt: timestamp('taken_at', { withTimezone: true }),
    publicUsePermissionId: uuid('public_use_permission_id'),
    createdAt,
  },
  (t) => [index('job_photos_job_phase_idx').on(t.jobId, t.phase)],
);

/** A photo reaches the public gallery only via a live, revocable permission. */
export const photoPermissions = pgTable('photo_permissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  customerId: uuid('customer_id')
    .notNull()
    .references(() => customers.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  scope: text('scope').notNull(),
  artifactStorageKey: text('artifact_storage_key'),
});

/* ------------------------------------------------------------------ *
 * invoices and payments
 * ------------------------------------------------------------------ */

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    jobId: uuid('job_id').references(() => jobs.id, { onDelete: 'set null' }),
    number: text('number').notNull().unique(),
    subtotalCents: integer('subtotal_cents').notNull().default(0),
    materialsCents: integer('materials_cents').notNull().default(0),
    taxCents: integer('tax_cents').notNull().default(0),
    totalCents: integer('total_cents').notNull().default(0),
    status: invoiceStatus('status').notNull().default('draft'),
    stripeInvoiceId: text('stripe_invoice_id'),
    hostedUrl: text('hosted_url'),
    issuedAt: timestamp('issued_at', { withTimezone: true }),
    dueAt: timestamp('due_at', { withTimezone: true }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [index('invoices_status_due_idx').on(t.status, t.dueAt)],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    amountCents: integer('amount_cents').notNull(),
    method: text('method').notNull(),
    stripePaymentIntentId: text('stripe_payment_intent_id'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    /** Recorded so gross margin reflects reality, not list price. */
    feeCents: integer('fee_cents').notNull().default(0),
  },
  (t) => [index('payments_invoice_idx').on(t.invoiceId)],
);

/* ------------------------------------------------------------------ *
 * partners and cross-cutting tables
 * ------------------------------------------------------------------ */

/** No commission or payout fields by design — see docs/03 §5. */
export const referralPartners = pgTable('referral_partners', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  company: text('company'),
  email: text('email'),
  phone: text('phone'),
  role: text('role'),
  brokerage: text('brokerage'),
  notes: text('notes'),
  status: text('status').notNull().default('active'),
  createdAt,
});

/** Append-only. UPDATE and DELETE are revoked at the role level. */
export const activityLog = pgTable(
  'activity_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id'),
    actorKind: actorKind('actor_kind').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    action: text('action').notNull(),
    fromStatus: text('from_status'),
    toStatus: text('to_status'),
    metadata: jsonb('metadata').notNull().default(sql`'{}'::jsonb`),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('activity_log_entity_idx').on(t.entityType, t.entityId, t.occurredAt)],
);

/** The seam where a queue slots in later (docs/01). */
export const emailLog = pgTable(
  'email_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    toEmail: text('to_email').notNull(),
    template: text('template').notNull(),
    entityType: text('entity_type'),
    entityId: uuid('entity_id'),
    providerMessageId: text('provider_message_id'),
    status: emailStatus('status').notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt,
  },
  (t) => [index('email_log_status_idx').on(t.status)],
);

/** Separate from leads so consent survives lead deletion and stays auditable. */
export const consents = pgTable(
  'consents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subjectEmail: text('subject_email').notNull(),
    kind: consentKind('kind').notNull(),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    policyVersion: text('policy_version').notNull(),
    evidence: jsonb('evidence').notNull().default(sql`'{}'::jsonb`),
  },
  (t) => [index('consents_subject_idx').on(t.subjectEmail, t.kind)],
);

/** Postgres-backed, so the MVP adds no Redis for a single-digit-per-day form. */
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
  count: integer('count').notNull().default(0),
});

/** Drives the hard launch gate in docs/03 §6. */
export const launchChecklistItems = pgTable('launch_checklist_items', {
  key: text('key').primaryKey(),
  label: text('label').notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  completedNote: text('completed_note'),
  sort: integer('sort').notNull().default(0),
});
