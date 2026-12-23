import { RuleTester } from 'eslint';
import tsParser from '@typescript-eslint/parser';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain ESM rule module without type declarations
import rule, { FORBIDDEN } from './no-unsupported-claims.mjs';

/** RuleTester drives Node's test globals; map them onto Vitest's. */
RuleTester.describe = describe as never;
RuleTester.it = it as never;

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tsParser as never,
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

ruleTester.run('no-unsupported-claims', rule, {
  valid: [
    { code: 'const a = "Small cosmetic touch-ups";' },
    { code: 'const a = "Pre-listing finishing details";' },
    { code: 'const a = "Scope reviewed before work is scheduled";' },
    { code: 'const a = "Request an estimate";' },
    // Near-misses that must not trip the rule.
    { code: 'const a = "We carry general liability insurance";' },
    { code: 'const a = "a CSLB-licensed professional";' },
    { code: 'const a = "";' },
    { code: 'const n = 42;' },
    { code: 'const a = `touch-ups in ${room}`;' },
  ],
  invalid: [
    {
      code: 'const a = "We are licensed and insured";',
      errors: [{ messageId: 'forbidden' }],
    },
    {
      code: 'const a = "LICENSED AND INSURED";',
      errors: [{ messageId: 'forbidden' }],
    },
    {
      code: 'const a = `Hire a licensed contractor today`;',
      errors: [{ messageId: 'forbidden' }],
    },
    {
      code: 'const a = "Guaranteed to increase your home value";',
      errors: [{ messageId: 'forbidden' }],
    },
    {
      code: 'const a = "flawless results";',
      errors: [{ messageId: 'forbidden' }],
    },
    {
      code: 'const el = <p>We fix anything</p>;',
      errors: [{ messageId: 'forbidden' }],
    },
  ],
});

describe('forbidden list', () => {
  it('is non-empty and lowercase, since matching lowercases the haystack', () => {
    expect(FORBIDDEN.length).toBeGreaterThan(0);
    for (const entry of FORBIDDEN as Array<{ phrase: string; why: string }>) {
      expect(entry.phrase).toBe(entry.phrase.toLowerCase());
      expect(entry.why.length).toBeGreaterThan(5);
    }
  });
});
