/**
 * @vitest-environment node
 *
 * Régression (prod, worker `observatoire-snapshot`) : « TypeError: Sentry.captureException is not
 * a function at generateAndPersistAnalysis ». Sous tsx, le module `@sentry/nextjs` n'expose pas
 * `captureException` : l'appel nu masquait l'erreur d'origine. Ici le module n'en a aucune.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({ init: () => undefined }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../snapshot", () => ({
  readLatestSnapshot: vi.fn(async () => ({ totalResponses: 12 })),
  countRealResponses: vi.fn(async () => 12),
}));
vi.mock("../../content-gen/providers/provider-router", () => ({
  generate: vi.fn(async () => {
    throw new Error("panne du fournisseur LLM");
  }),
}));

import { generateAndPersistAnalysis } from "../analysis";

describe("generateAndPersistAnalysis sous le worker", () => {
  it("🔴 rend { ok:false, reason:'exception' } au lieu de lever un TypeError Sentry", async () => {
    await expect(generateAndPersistAnalysis({ force: true })).resolves.toEqual({
      ok: false,
      reason: "exception",
    });
  });
});
