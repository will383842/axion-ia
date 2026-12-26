/**
 * Configuration à part : le `include` du dépôt ne regarde pas `docs/`, et la recette ne doit pas entrer
 * dans la CI. Lancer depuis la racine :
 *   node_modules/.bin/vitest run --root . --config docs/recette-emails/vitest.config.ts
 */
import path from "node:path";
import { defineConfig } from "vitest/config";

const racine = path.resolve(import.meta.dirname, "../..");

export default defineConfig({
  test: {
    pool: "forks",
    environment: "node",
    globals: true,
    include: ["docs/recette-emails/rendre.spec.tsx"],
    testTimeout: 120_000,
    env: { NEXT_PUBLIC_SITE_URL: "https://axion-ia.com" },
  },
  resolve: {
    alias: {
      "@": path.join(racine, "src"),
      "server-only": path.join(racine, "vitest.server-only-stub.ts"),
    },
  },
});
