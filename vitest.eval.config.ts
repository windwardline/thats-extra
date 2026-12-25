import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

// Live-model evals: `npm run eval`. Kept out of `npm test`, which needs no key.
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: { include: ["evals/**/*.eval.ts"], environment: "node", testTimeout: 90_000 },
});
