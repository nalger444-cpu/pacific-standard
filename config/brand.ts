/**
 * Every user-visible brand string lives here (ADR-1).
 *
 * The name "Pacific Standard" has NOT been trademark-cleared and the domain is
 * not confirmed. Centralising these strings means a forced rename is a one-file
 * change. A lint rule fails the build if a brand literal appears in a component.
 *
 * Values marked TBD are placeholders and must be replaced before launch; the
 * launch checklist (lib/domain/launch-checklist.ts) gates on them.
 */

export const BRAND = {
  /** Trade name as displayed. */
  name: 'Pacific Standard',

  /**
   * Paired with a descriptor wherever context is absent — the bare name says
   * nothing about the service and gives search engines no signal.
   * See brand/brand-direction.md.
   */
  nameWithDescriptor: 'Pacific Standard — Listing Preparation',

  /** Registered legal entity name. TBD: pending entity formation (decision 9). */
  legalName: null as string | null,

  tagline: 'The little details make the sale.',

  shortDescription:
    'Small cosmetic touch-ups for homeowners and real estate professionals preparing a property for market.',

  /** TBD: pending registrar check (decision 5). */
  domain: null as string | null,

  contact: {
    /** TBD: dedicated business line, not a personal mobile (decision 6). */
    phone: null as string | null,
    email: null as string | null,
    /** Displayed on /contact and in the footer. */
    hours: 'Monday–Saturday, 8am–5pm',
    responseExpectation: 'We reply to estimate requests within one business day.',
  },

  /** Home base for travel calculations. TBD: pending decision 4. */
  homeBase: {
    city: null as string | null,
    postalCode: null as string | null,
  },

  social: {
    googleBusinessProfile: null as string | null,
  },
} as const;

/** True when every launch-critical brand placeholder has a real value. */
export function brandIsLaunchReady(): boolean {
  return (
    BRAND.legalName !== null &&
    BRAND.domain !== null &&
    BRAND.contact.phone !== null &&
    BRAND.contact.email !== null &&
    BRAND.homeBase.postalCode !== null
  );
}

/** Names of the placeholders still outstanding, for the launch checklist UI. */
export function brandPlaceholders(): string[] {
  const missing: string[] = [];
  if (BRAND.legalName === null) missing.push('legal entity name');
  if (BRAND.domain === null) missing.push('domain');
  if (BRAND.contact.phone === null) missing.push('business phone');
  if (BRAND.contact.email === null) missing.push('business email');
  if (BRAND.homeBase.postalCode === null) missing.push('home base postal code');
  return missing;
}
