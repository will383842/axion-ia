/** Un second passage sur un job déjà déposé ne crée jamais une deuxième fiche de relecture. */
import { describe, expect, it, vi } from "vitest";

const fiches = new Map<string, unknown>();
vi.mock("@/lib/prisma", () => {
  const tx = {
    contentGenJob: { updateMany: vi.fn(async () => ({ count: 1 })) },
    reviewQueue: {
      upsert: vi.fn(async (a: { where: { jobId: string }; create: unknown }) => {
        if (!fiches.has(a.where.jobId)) fiches.set(a.where.jobId, a.create);
      }),
    },
  };
  return { prisma: { ...tx, $transaction: async (f: (t: typeof tx) => unknown) => f(tx) } };
});
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));
vi.mock("../../shared/generation-log", () => ({ logStep: vi.fn() }));

import { produireParChaine, reprendreEnAvalChaine, type DependancesFacade } from "./execution-io";

describe("second passage", () => {
  it("issue a_relire déjà écrite : rien n'est relancé, une seule fiche", async () => {
    const lancer = vi.fn();
    const deps = {
      estStub: () => false,
      lireSortieJob: async () => ({ chaine: { issue: "a_relire" } }),
      lancer,
    } as unknown as DependancesFacade;
    const r = await produireParChaine(
      { jobId: "j1", contentType: "blog_article", sujet: {} as never },
      deps,
    );
    expect(r).toEqual({ issue: "deja_traite", etat: "a_relire" });
    expect(lancer).not.toHaveBeenCalled();
    await reprendreEnAvalChaine("j1", "a_relire", "failed");
    await reprendreEnAvalChaine("j1", "a_relire", "failed");
    expect(fiches.size).toBe(1);
  });
});
