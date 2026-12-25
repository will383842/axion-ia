/** Le bouton « Générer un article » rend le refus à l'écran (Next masque le texte d'une erreur levée). */
import { describe, expect, it, vi } from "vitest";

const { enqueueMock } = vi.hoisted(() => ({ enqueueMock: vi.fn() }));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/actions/content-gen/_auth", () => ({
  requireAdmin: async () => ({ id: "a", role: "admin" }),
}));
vi.mock("@/server/actions/content-gen/enqueue", () => ({ enqueueDirectGen: enqueueMock }));
vi.mock("@/server/observatoire/snapshot", () => ({
  readLatestSnapshot: async () => ({ totalResponses: 5, distributions: {}, insights: {} }),
  countRealResponses: async () => 5,
  recomputeAndPersistSnapshot: vi.fn(),
}));

import { generateBarometerArticleForm } from "../admin";

describe("generateBarometerArticleForm", () => {
  it("renvoie { ok:false, message } quand le lancement est refusé", async () => {
    enqueueMock.mockResolvedValue({ ok: false, message: "La file de génération est injoignable." });
    const etat = await generateBarometerArticleForm(null, new FormData());
    expect(etat).toEqual({ ok: false, message: "La file de génération est injoignable." });
  });

  it("renvoie { ok:true } quand le job est lancé", async () => {
    enqueueMock.mockResolvedValue({ ok: true, jobId: "j1", dejaLance: false });
    const etat = await generateBarometerArticleForm(null, new FormData());
    expect(etat).toEqual({ ok: true });
  });
});
