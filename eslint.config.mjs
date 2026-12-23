import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import noUnsupportedClaims from './eslint-rules/no-unsupported-claims.mjs';

/** Local rules, kept in-repo so compliance checks travel with the code. */
const pacificStandard = {
  rules: { 'no-unsupported-claims': noUnsupportedClaims },
};

const config = [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'coverage/**',
      'lib/db/migrations/**',
      'next-env.d.ts',
    ],
  },

  ...nextCoreWebVitals,
  ...nextTypescript,

  {
    files: ['**/*.{ts,tsx,mjs}'],
    plugins: { 'pacific-standard': pacificStandard },
    rules: {
      'pacific-standard/no-unsupported-claims': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },

  {
    // The forbidden list itself, and the tests that exercise it, must be able to
    // contain the phrases.
    files: ['config/compliance.ts', '**/*.test.ts', 'eslint-rules/**'],
    rules: { 'pacific-standard/no-unsupported-claims': 'off' },
  },
];

export default config;
