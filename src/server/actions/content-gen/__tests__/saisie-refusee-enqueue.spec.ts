/** D4 : une saisie refusée au lancement est RENVOYÉE en français, pas levée. */
import { describe, expect, it, vi } from "vitest";

const { lancer } = vi.hoisted(() => ({ lancer: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/content-gen/queue/lancement-manuel", () => ({
  creneauAntiDoublon: () => 1,
  lancerGenerationManuelle: lancer,
}));
vi.mock("../_auth", () => ({ requireAdmin: async () => ({ userId: "u1", role: "admin" }) }));

import { enqueueDirectGen } from "../enqueue";

const ENQ = { contentType: "blog_article", targetSearchIntent: "local" } as const;

describe("enqueueDirectGen : saisie refusée", () => {
  it.each(["Lyon 3", "Saint-Étienne", "x".repeat(121)])("ville « %s »", async (ville) => {
    const r = await enqueueDirectGen({ ...ENQ, anchorVilleSlug: ville });
    expect(r).toEqual({
      ok: false,
      message: "Ville : écrivez son identifiant en minuscules, sans espace ni accent (ex. lyon).",
    });
    expect(lancer).not.toHaveBeenCalled();
  });

  it("une ville bien écrite part", async () => {
    lancer.mockResolvedValue({ ok: true, jobId: "j1", dejaLance: false });
    const r = await enqueueDirectGen({ ...ENQ, anchorVilleSlug: "saint-etienne" });
    expect(r.ok).toBe(true);
  });
});
