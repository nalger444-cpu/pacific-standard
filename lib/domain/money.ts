/**
 * Money is integer cents, always (ADR-7).
 *
 * No floats, no decimal strings in application code. The §7048 ceiling guard
 * compares integers, so there is no rounding class of bug in the one calculation
 * that carries legal consequence. Currency is fixed USD.
 */

declare const centsBrand: unique symbol;

/** A non-negative integer number of US cents. */
export type Cents = number & { readonly [centsBrand]: 'Cents' };

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}

/** Construct Cents, rejecting anything that is not a non-negative safe integer. */
export function cents(value: number): Cents {
  if (!Number.isInteger(value)) {
    throw new MoneyError(`cents must be an integer, received ${value}`);
  }
  if (value < 0) {
    throw new MoneyError(`cents must not be negative, received ${value}`);
  }
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError(`cents must be a safe integer, received ${value}`);
  }
  return value as Cents;
}

export const ZERO: Cents = cents(0);

/** Parse user input in dollars ("1,234.50", "$18.25") into Cents. */
export function dollarsToCents(input: string | number): Cents {
  const raw = typeof input === 'number' ? String(input) : input.trim().replace(/[$,\s]/g, '');
  if (raw === '') throw new MoneyError('empty money input');
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new MoneyError(`not a valid dollar amount: "${input}"`);
  }
  const [whole, fraction = ''] = raw.split('.');
  const padded = fraction.padEnd(2, '0');
  return cents(Number(whole) * 100 + Number(padded));
}

export function addCents(...values: readonly Cents[]): Cents {
  return cents(values.reduce<number>((total, v) => total + v, 0));
}

/** Subtract, clamping at zero — a negative total is never meaningful here. */
export function subtractCents(minuend: Cents, subtrahend: Cents): Cents {
  return cents(Math.max(0, minuend - subtrahend));
}

/**
 * Multiply by a quantity. Quantities may be fractional (2.5 hours), so the
 * result is rounded half-up to the nearest cent exactly once, at this boundary.
 */
export function multiplyCents(unit: Cents, quantity: number): Cents {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new MoneyError(`quantity must be a non-negative finite number, received ${quantity}`);
  }
  return cents(Math.round(unit * quantity));
}

/** Format for display. Used on estimates, invoices, and the ceiling indicator. */
export function formatUsd(value: Cents, options: { showCents?: boolean } = {}): string {
  const showCents = options.showCents ?? true;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: showCents ? 2 : 0,
    maximumFractionDigits: showCents ? 2 : 0,
  }).format(value / 100);
}

/** True when `value` is a valid Cents at runtime — for parsing DB rows. */
export function isCents(value: unknown): value is Cents {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}
