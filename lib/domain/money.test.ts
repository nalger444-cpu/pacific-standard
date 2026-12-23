import { describe, expect, it } from 'vitest';
import {
  addCents,
  cents,
  dollarsToCents,
  formatUsd,
  isCents,
  MoneyError,
  multiplyCents,
  subtractCents,
  ZERO,
} from './money';

describe('cents', () => {
  it('accepts non-negative integers', () => {
    expect(cents(0)).toBe(0);
    expect(cents(99_900)).toBe(99_900);
  });

  it.each([1.5, -1, NaN, Infinity, Number.MAX_VALUE])('rejects %s', (bad) => {
    expect(() => cents(bad)).toThrow(MoneyError);
  });
});

describe('dollarsToCents', () => {
  it.each([
    ['149', 14_900],
    ['149.00', 14_900],
    ['$699.99', 69_999],
    ['1,234.50', 123_450],
    ['0.05', 5],
    ['0.5', 50],
    [699.99, 69_999],
  ])('parses %s to %i cents', (input, expected) => {
    expect(dollarsToCents(input)).toBe(expected);
  });

  it.each(['', 'abc', '1.234', '-5', '1.2.3', '$'])('rejects "%s"', (bad) => {
    expect(() => dollarsToCents(bad)).toThrow(MoneyError);
  });
});

describe('arithmetic', () => {
  it('adds without floating point drift', () => {
    // The classic 0.1 + 0.2 case, in cents: exact.
    expect(addCents(cents(10), cents(20))).toBe(30);
    expect(addCents(cents(69_900), cents(9_000), cents(5_000), cents(15_000))).toBe(98_900);
  });

  it('returns zero for an empty sum', () => {
    expect(addCents()).toBe(ZERO);
  });

  it('clamps subtraction at zero rather than going negative', () => {
    expect(subtractCents(cents(100), cents(250))).toBe(0);
    expect(subtractCents(cents(250), cents(100))).toBe(150);
  });

  it('rounds multiplication exactly once, half-up', () => {
    expect(multiplyCents(cents(8_500), 2.5)).toBe(21_250);
    // 333 * 3 = 999 exactly; no accumulated drift
    expect(multiplyCents(cents(333), 3)).toBe(999);
    // half-up at the boundary
    expect(multiplyCents(cents(101), 0.5)).toBe(51);
  });

  it('rejects a negative or non-finite quantity', () => {
    expect(() => multiplyCents(cents(100), -1)).toThrow(MoneyError);
    expect(() => multiplyCents(cents(100), Infinity)).toThrow(MoneyError);
  });
});

describe('formatUsd', () => {
  it('formats with cents by default', () => {
    expect(formatUsd(cents(99_900))).toBe('$999.00');
    expect(formatUsd(cents(0))).toBe('$0.00');
    expect(formatUsd(cents(123_450))).toBe('$1,234.50');
  });

  it('can omit cents', () => {
    expect(formatUsd(cents(69_900), { showCents: false })).toBe('$699');
  });
});

describe('isCents', () => {
  it.each([[0, true], [100, true], [-1, false], [1.5, false], ['100', false], [null, false]])(
    'isCents(%s) === %s',
    (value, expected) => {
      expect(isCents(value)).toBe(expected);
    },
  );
});
