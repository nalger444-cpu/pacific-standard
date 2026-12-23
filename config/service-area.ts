/**
 * Service area and travel policy.
 *
 * The /service-area page and the estimate form's ZIP gate both read THIS file,
 * so the page can never advertise coverage the form accepts, or vice versa —
 * which is the failure the blueprint warns about in §2.
 *
 * PENDING decision 4 (docs/00): home base postal code and drive-time tolerance.
 * The cities enabled below are the roadmap's recommended launch set, not a
 * confirmed choice. `serviceAreaConfirmed` gates the launch checklist.
 */

export type TravelTier = 'core' | 'extended' | 'not_served';

export interface ServiceCity {
  readonly name: string;
  /**
   * ZIP codes for the city. NOTE: ZIP boundaries do not align with city
   * boundaries — verify against USPS before launch, and expect some ZIPs to
   * straddle a served and an unserved city.
   */
  readonly postalCodes: readonly string[];
  readonly tier: TravelTier;
  /** False until coverage and travel economics are validated. */
  readonly enabled: boolean;
}

/**
 * Travel fees are part of the project aggregate and therefore count against the
 * §7048 ceiling. At a sub-$1,000 ticket a long drive destroys the margin, which
 * is why the extended tier carries a fee rather than being absorbed.
 */
export const TRAVEL_TIERS: Record<Exclude<TravelTier, 'not_served'>, { feeCents: number; label: string }> = {
  core: { feeCents: 0, label: 'No travel fee' },
  extended: { feeCents: 4_900, label: '$49 travel fee' },
};

export const SERVICE_CITIES: readonly ServiceCity[] = [
  // Recommended launch set — short drive from a South Orange County base.
  { name: 'Rancho Santa Margarita', postalCodes: ['92688', '92679'], tier: 'core', enabled: true },
  { name: 'Mission Viejo', postalCodes: ['92691', '92692'], tier: 'core', enabled: true },
  { name: 'Lake Forest', postalCodes: ['92630', '92610'], tier: 'core', enabled: true },
  { name: 'Ladera Ranch', postalCodes: ['92694'], tier: 'core', enabled: true },
  { name: 'Rancho Mission Viejo', postalCodes: ['92694'], tier: 'core', enabled: true },

  // Held back until travel economics are measured (docs/00 decision 4).
  { name: 'Laguna Niguel', postalCodes: ['92677'], tier: 'extended', enabled: false },
  { name: 'San Clemente', postalCodes: ['92672', '92673', '92674'], tier: 'extended', enabled: false },
  { name: 'Dana Point', postalCodes: ['92624', '92629'], tier: 'extended', enabled: false },
  {
    name: 'Irvine',
    postalCodes: ['92602', '92603', '92604', '92606', '92612', '92614', '92617', '92618', '92620'],
    tier: 'extended',
    enabled: false,
  },
  {
    name: 'Newport Beach',
    postalCodes: ['92657', '92660', '92661', '92662', '92663'],
    tier: 'extended',
    enabled: false,
  },
] as const;

/**
 * Must be set true in the launch checklist once the home base and radius are
 * decided and each enabled city has been confirmed as genuinely served.
 */
export const serviceAreaConfirmed = false;

/** Cities currently advertised. The /service-area page renders exactly this. */
export function servedCities(): ServiceCity[] {
  return SERVICE_CITIES.filter((c) => c.enabled);
}

/** Cities under consideration, listed separately and never blended in. */
export function pendingCities(): ServiceCity[] {
  return SERVICE_CITIES.filter((c) => !c.enabled);
}

export interface ServiceAreaResult {
  readonly served: boolean;
  readonly tier: TravelTier;
  readonly city: string | null;
  readonly travelFeeCents: number;
}

/**
 * The form gate. A ZIP may appear in more than one city (92694 covers both
 * Ladera Ranch and Rancho Mission Viejo), so the first *enabled* match wins and
 * the cheaper tier is preferred when a ZIP straddles tiers.
 */
export function checkServiceArea(postalCode: string): ServiceAreaResult {
  const zip = postalCode.trim().slice(0, 5);
  const matches = SERVICE_CITIES.filter((c) => c.enabled && c.postalCodes.includes(zip));

  if (matches.length === 0) {
    return { served: false, tier: 'not_served', city: null, travelFeeCents: 0 };
  }

  const best = matches.find((c) => c.tier === 'core') ?? matches[0]!;
  const tier = best.tier as Exclude<TravelTier, 'not_served'>;
  return {
    served: true,
    tier: best.tier,
    city: best.name,
    travelFeeCents: TRAVEL_TIERS[tier].feeCents,
  };
}
