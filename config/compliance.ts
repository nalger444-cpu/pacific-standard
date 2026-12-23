/**
 * The compliance control surface (docs/03-compliance-to-product.md).
 *
 * This file is the single source of truth for the legal posture the business
 * operates under. Flipping `licenseStatus` changes site disclosure, estimate
 * ceiling behaviour, and staff availability together — that is how the platform
 * scales from unlicensed validation to a licensed property-preparation company
 * without a rewrite.
 *
 * NOT LEGAL ADVICE. Every threshold below is a planning input that must be
 * verified with CSLB, counsel, and an insurance broker. Sources are cited so
 * each can be rechecked; docs/09 schedules a quarterly re-verification because
 * the threshold changed in 2025 and penalties changed in 2026.
 */

export type LicenseStatus = 'unlicensed_minor_work' | 'licensed';

export const COMPLIANCE = {
  /**
   * Decided 2026-12-22: validate unlicensed for 6–12 months while pursuing
   * C-33 (Painting and Decorating) in parallel. See docs/00 decision 1.
   */
  licenseStatus: 'unlicensed_minor_work' as LicenseStatus,

  /** Set when a licence is issued; CSLB requires it in advertising. */
  cslbLicenseNumber: null as string | null,

  /**
   * California B&P §7048 minor-work exemption: the aggregate contract price for
   * labour, materials, and all other items must be LESS THAN $1,000 (raised from
   * $500 by AB 2622, effective 2025-01-01).
   *
   * This is the statutory figure itself and the comparison is strictly-less-than,
   * so $999.99 passes and $1,000.00 does not. A safety margin is handled by
   * `ceilingWarningCents` instead of by lowering this, because the aggregate is
   * computed exactly in integer cents — there is no arithmetic slack to absorb,
   * and silently blocking lawful work has its own cost.
   *
   * Verify: leginfo.legislature.ca.gov (AB 2622, B&P §7048) and CSLB bulletin 24-07.
   */
  projectCeilingCents: 100_000,

  /**
   * Soft threshold. Above this the estimate builder shows a caution and the
   * remaining headroom, but does not block. Gives the operator room to notice a
   * project drifting toward the limit before an add-on pushes it over.
   */
  ceilingWarningCents: 90_000,

  /**
   * A hard block, not a warning. An override is possible but must carry a typed
   * reason, which is written to the activity log and to
   * projects.ceiling_override_reason.
   */
  ceilingHardBlock: true,

  /**
   * CSLB counts the total value of the project, not the invoice; a larger
   * project may not be broken into smaller invoices. When a new estimate is
   * drafted against a property with a project inside this window, the builder
   * forces an explicit "same project or separate project?" decision.
   */
  sameProjectLookbackDays: 90,

  /** The exemption does not apply to work requiring a permit of any kind. */
  requirePermitScreening: true,

  /**
   * Employing or hiring anyone to assist voids the exemption outright, so this
   * must stay false while unlicensed. Enforced by assertComplianceInvariants().
   */
  staffAccountsEnabled: false,

  /**
   * Decided 2026-12-22 (helpers "unsure"): nullable assignee/role columns exist
   * from Phase 0 so adding staff after licensure is additive, not a migration
   * touching every table. No UI reads them while staffAccountsEnabled is false.
   */
  staffSchemaSeams: true,

  /** EPA RRP applies to pre-1978 housing. Null year_built is treated as pre-1978. */
  leadPaintYearThreshold: 1978,

  /**
   * EPA's minor repair and maintenance exemption: 6 sq ft or less of interior
   * painted surface per room (20 sq ft exterior). The exemption does NOT apply
   * to window replacement, demolition, or prohibited practices — and high-speed
   * sanding without HEPA containment is a prohibited practice, which the service
   * menu's "light sanding" can walk into.
   *
   * Verify: 40 CFR 745.83 directly. Sources disagree on whether the limit is
   * per-room-per-project or cumulative, and HUD's parallel definition is
   * stricter (2 sq ft interior).
   */
  rrpInteriorSqftPerRoom: 6,
  rrpExteriorSqft: 20,

  /**
   * Hard launch gate: general liability must be bound before any site visit.
   * The public estimate form stays disabled until this is true.
   */
  insuranceBound: false,
} as const;

/**
 * Phrases that must never reach a user-visible surface unless they are factually
 * true. Enforced by the ESLint rule in eslint-rules/no-unsupported-claims.js,
 * which fails CI. Drawn from the blueprint's own copy guardrails (§9).
 */
export const FORBIDDEN_CLAIM_PHRASES = [
  'licensed and insured',
  'licensed contractor',
  'fully licensed',
  'certified inspection',
  'we fix anything',
  'guaranteed to increase',
  'increase your sale price',
  'sell faster',
  'flawless',
  'invisible repair',
] as const;

/** Non-removable disclosures that render on every estimate and invoice. */
export const REQUIRED_DISCLOSURES = {
  /**
   * B&P §7027.2 permits an unlicensed person to advertise for work under the
   * threshold ONLY if the advertisement states they are not licensed. Under
   * §7048(c)(1) an advertisement that *suggests* contractor status defeats the
   * exemption entirely. §7027.1 makes advertising without a licence a misdemeanour.
   *
   * VERIFY THE EXACT REQUIRED WORDING WITH CSLB BEFORE LAUNCH. The string below
   * is a conservative placeholder, not verified statutory language.
   */
  notLicensed:
    'Pacific Standard is not licensed by the California Contractors State License Board. ' +
    'We accept only projects with a total price, including labor and materials, under $1,000 ' +
    'that do not require a building permit.',

  /**
   * The single most useful expectation-setting sentence in the business. Scope
   * disputes are the primary operational risk in cosmetic work because touch-ups
   * visibly do not blend and customers are surprised by it.
   */
  blendLimitation:
    'Spot touch-ups may not blend perfectly. Age, fading, sheen, texture, and differences in ' +
    'prior paint all affect the result, and we cannot guarantee an invisible repair.',

  /** Rendered whenever a screening recorded an observed condition. */
  materialDefect:
    'Cosmetic work does not address or resolve any underlying condition. Conditions we observe ' +
    'are documented and referred to an appropriate professional; they are not concealed.',
} as const;

/** True when the advertising disclosure must render. */
export function requiresNotLicensedDisclosure(): boolean {
  return COMPLIANCE.licenseStatus === 'unlicensed_minor_work';
}

/**
 * What appears in the footer and on every estimate: either the disclosure or,
 * once licensed, the licence number CSLB requires in advertising.
 */
export function advertisingDisclosure(): string {
  if (requiresNotLicensedDisclosure()) return REQUIRED_DISCLOSURES.notLicensed;
  const number = COMPLIANCE.cslbLicenseNumber;
  /* c8 ignore next */
  if (number === null) throw new Error('licensed status requires cslbLicenseNumber');
  return `CSLB License #${number}`;
}

/** Whether the project ceiling applies to this posture at all. */
export function ceilingApplies(): boolean {
  return COMPLIANCE.licenseStatus === 'unlicensed_minor_work';
}

/**
 * Fails fast on a configuration that is internally inconsistent. Called at module
 * load in lib/domain/index.ts so a bad deploy breaks the build, not a customer.
 */
export function assertComplianceInvariants(): void {
  const c = COMPLIANCE;
  if (c.licenseStatus === 'licensed' && c.cslbLicenseNumber === null) {
    throw new Error('COMPLIANCE: licensed status requires cslbLicenseNumber');
  }
  if (c.licenseStatus === 'unlicensed_minor_work' && c.cslbLicenseNumber !== null) {
    throw new Error('COMPLIANCE: unlicensed status must not carry a licence number');
  }
  if (c.licenseStatus === 'unlicensed_minor_work' && c.staffAccountsEnabled) {
    throw new Error(
      'COMPLIANCE: staffAccountsEnabled must be false while unlicensed — ' +
        'employing anyone voids the B&P §7048 minor-work exemption',
    );
  }
  if (c.projectCeilingCents <= 0) {
    throw new Error('COMPLIANCE: projectCeilingCents must be positive');
  }
  if (c.licenseStatus === 'unlicensed_minor_work' && c.projectCeilingCents > 100_000) {
    throw new Error(
      'COMPLIANCE: projectCeilingCents must not exceed $1,000 while relying on the exemption',
    );
  }
  if (c.ceilingWarningCents > c.projectCeilingCents) {
    throw new Error('COMPLIANCE: ceilingWarningCents must not exceed projectCeilingCents');
  }
}
