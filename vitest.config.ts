import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    // Boots i18next for every suite so t() renders the English catalog.
    setupFiles: ["src/test/vitest-setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    // Pure-logic suites run faster in node; component suites opt into jsdom
    // with a `// @vitest-environment jsdom` comment or live under components/.
    environmentMatchGlobs: [
      ["src/components/**/*.test.tsx", "jsdom"],
      ["src/**/*.test.ts", "node"],
    ],
  },
});
