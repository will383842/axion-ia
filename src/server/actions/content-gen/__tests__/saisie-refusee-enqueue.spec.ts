/**
 * D4 : une saisie refusée au lancement est RENVOYÉE en français, pas levée.
 * Un vrai nom de ville n'est jamais refusé : il est ramené à son identifiant.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { lancer } = vi.hoisted(() => ({ lancer: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/content-gen/queue/lancement-manuel", () => ({
  creneauAntiDoublon: () => 1,
  lancerGenerationManuelle: lancer,
}));
vi.mock("../_auth", () => ({
  requireAdmin: async () => ({ userId: "u1", role: "admin" }),
  requireAdminWriteRateLimited: async () => ({ userId: "u1", role: "admin" }),
}));

import { dispatchAdHocJob } from "../adhoc";
import { enqueueDirectGen } from "../enqueue";

const ENQ = { contentType: "blog_article", targetSearchIntent: "local" } as const;

describe("enqueueDirectGen : saisie refusée", () => {
  beforeEach(() => lancer.mockReset());

  it.each(["!!!", "   ", "x".repeat(121)])("ville illisible « %s »", async (ville) => {
    const r = await enqueueDirectGen({ ...ENQ, anchorVilleSlug: ville });
    expect(r).toEqual({ ok: false, message: "Ville : écrivez son nom (ex. Saint-Étienne)." });
    expect(lancer).not.toHaveBeenCalled();
  });

  it.each([
    ["lyon", "lyon"],
    ["saint-etienne", "saint-etienne"],
    ["Lyon 3e", "lyon-3e"],
    ["Saint-Étienne", "saint-etienne"],
    ["L'Haÿ-les-Roses", "l-hay-les-roses"],
    ["L’Haÿ-les-Roses", "l-hay-les-roses"],
    ["Œuilly", "oeuilly"],
  ])("« %s » part sous l'identifiant « %s »", async (ville, identifiant) => {
    lancer.mockResolvedValue({ ok: true, jobId: "j1", dejaLance: false });
    const r = await enqueueDirectGen({ ...ENQ, anchorVilleSlug: ville });
    expect(r.ok).toBe(true);
    expect(lancer.mock.calls[0]![0].donnees.anchorVilleSlug).toBe(identifiant);
  });

  it("deux écritures de la même ville donnent la même clé anti-doublon", async () => {
    lancer.mockResolvedValue({ ok: true, jobId: "j1", dejaLance: false });
    await enqueueDirectGen({ ...ENQ, anchorVilleSlug: "Saint-Étienne" });
    await enqueueDirectGen({ ...ENQ, anchorVilleSlug: "saint-etienne" });
    const cles = lancer.mock.calls.map((c) => c[0].idempotencyKey);
    expect(cles[0]).toBe(cles[1]);
  });
});

describe("dispatchAdHocJob : même règle pour la ville", () => {
  beforeEach(() => lancer.mockReset());

  it("un vrai nom est ramené à son identifiant", async () => {
    lancer.mockResolvedValue({ ok: true, jobId: "j1", dejaLance: false });
    await dispatchAdHocJob({ contentType: "blog_article", anchorVilleSlug: "L'Haÿ-les-Roses" });
    expect(lancer.mock.calls[0]![0].donnees.anchorVilleSlug).toBe("l-hay-les-roses");
  });

  it("une ville illisible est refusée en français, rien n'est lancé", async () => {
    const r = await dispatchAdHocJob({ contentType: "blog_article", anchorVilleSlug: "!!!" });
    expect(r).toEqual({ ok: false, message: "Ville : écrivez son nom (ex. Saint-Étienne)." });
    expect(lancer).not.toHaveBeenCalled();
  });
});
