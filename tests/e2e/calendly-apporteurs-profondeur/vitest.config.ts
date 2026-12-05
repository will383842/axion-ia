import { defineConfig } from "vitest/config";
import path from "node:path";

// Essais en profondeur du parcours Calendly des apporteurs — bac à sable LOCAL uniquement.
// Vrai Postgres, vrai Redis, vrai worker (processus à part), puits SMTP : aucun e-mail réel.
export default defineConfig({
  test: {
    pool: "forks",
    fileParallelism: false,
    environment: "node",
    globals: true,
    include: ["tests/e2e/calendly-apporteurs-profondeur/*.essai.ts"],
    testTimeout: 180_000,
    hookTimeout: 120_000,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "../../../src"),
      "server-only": path.resolve(import.meta.dirname, "../../../vitest.server-only-stub.ts"),
    },
  },
});
