/**
 * ESLint rule: no unsupported marketing or licensing claims.
 *
 * The blueprint (§9) and docs/07 forbid copy that implies a licence, a
 * certification, an inspection, a guaranteed outcome, or a flawless repair.
 * Some of these are not merely overpromising: under California B&P §7048(c)(1),
 * an advertisement that *suggests* contractor status defeats the minor-work
 * exemption entirely, and §7027.1 makes advertising without a licence a
 * misdemeanour.
 *
 * Copy lives in the repo rather than a CMS precisely so this rule can run on it
 * (docs/04). The rule checks string literals, template literals, and JSX text.
 *
 * Allowed only in:
 *   - config/compliance.ts  (where the forbidden list itself is declared)
 *   - *.test.ts             (where the rule and the phrases are tested)
 *   - docs/, brand/         (prose about the rules, not copy shown to users)
 */

const FORBIDDEN = [
  { phrase: 'licensed and insured', why: 'implies a CSLB licence; verify before use' },
  { phrase: 'licensed contractor', why: 'implies a CSLB licence' },
  { phrase: 'fully licensed', why: 'implies a CSLB licence' },
  { phrase: 'certified inspection', why: 'implies a certification and an inspection service' },
  { phrase: 'we fix anything', why: 'contradicts the documented scope limits' },
  { phrase: 'guaranteed to increase', why: 'unsupported claim about sale outcome' },
  { phrase: 'increase your sale price', why: 'unsupported claim about sale outcome' },
  { phrase: 'sell faster', why: 'unsupported claim about days on market' },
  { phrase: 'flawless', why: 'contradicts the required blend-limitation disclosure' },
  { phrase: 'invisible repair', why: 'contradicts the required blend-limitation disclosure' },
];

/** @type {import('eslint').Rule.RuleModule} */
const rule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow marketing or licensing claims that are unsupported or that could defeat the ' +
        'B&P §7048 minor-work exemption',
    },
    schema: [],
    messages: {
      forbidden:
        'Unsupported claim: "{{phrase}}" — {{why}}. See docs/03-compliance-to-product.md. ' +
        'If this is now factually true, change config/compliance.ts rather than hard-coding it.',
    },
  },

  create(context) {
    function check(node, raw) {
      if (typeof raw !== 'string' || raw.length === 0) return;
      const haystack = raw.toLowerCase();
      for (const { phrase, why } of FORBIDDEN) {
        if (haystack.includes(phrase)) {
          context.report({ node, messageId: 'forbidden', data: { phrase, why } });
          return;
        }
      }
    }

    return {
      Literal(node) {
        check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.raw);
      },
      JSXText(node) {
        check(node, node.value);
      },
    };
  },
};

export default rule;
export { FORBIDDEN };
