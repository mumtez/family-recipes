import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/", "next-env.d.ts", "private/", "playwright-report/", "test-results/"] },
  ...next,
  ...typescript,
  {
    rules: {
      // Photos are resized by us, and Next's image optimizer is switched off.
      "@next/next/no-img-element": "off",
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='style']",
          message: "The Content Security Policy blocks inline styles. Use a CSS module.",
        },
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: "Text from people is always shown as plain text.",
        },
      ],
    },
  },
];

export default config;
