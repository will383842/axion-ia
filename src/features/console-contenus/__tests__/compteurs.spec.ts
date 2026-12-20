import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  jobCount: vi.fn(),
  campagneCount: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { count: h.jobCount },
    coverageCampaign: { count: h.campagneCount },
    reviewQueue: {
      count: vi.fn(() => Promise.reject(new Error("ReviewQueue ne doit plus être lue"))),
    },
  },
}));
vi.mock("next/cache", () => ({
  unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn,
  revalidateTag: h.revalidateTag,
}));

import { ETIQUETTE_COMPTEURS, filtreARelire } from "../compteurs-donnees";
import { compterARelire, compterMenu } from "../compteurs";
import { rafraichirCompteurs } from "../contrat-serveur";

describe("« à relire » : une seule définition (needs_review + relecture pending)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("filtreARelire cible les jobs needs_review dont la relecture est pending", () => {
    expect(filtreARelire()).toEqual({
      status: "needs_review",
      reviewQueue: { is: { status: "pending" } },
    });
  });

  it("compterARelire et la pastille utilisent ce filtre", async () => {
    h.jobCount.mockResolvedValue(4);
    h.campagneCount.mockResolvedValue(2);
    expect(await compterARelire()).toBe(4);
    expect(await compterMenu()).toEqual({ aRelire: 4, campagnesEnCours: 2 });
    for (const appel of h.jobCount.mock.calls) {
      expect(appel[0]).toEqual({ where: filtreARelire() });
    }
  });

  it("une panne de base remonte (aucune erreur avalée)", async () => {
    h.jobCount.mockRejectedValue(new Error("base absente"));
    h.campagneCount.mockResolvedValue(0);
    await expect(compterMenu()).rejects.toThrow("base absente");
  });

  it("rafraichirCompteurs invalide l'étiquette avec le profil qui expire vraiment", () => {
    rafraichirCompteurs();
    expect(h.revalidateTag).toHaveBeenCalledTimes(1);
    expect(h.revalidateTag.mock.calls[0]![0]).toBe(ETIQUETTE_COMPTEURS);
    expect(h.revalidateTag.mock.calls[0]).toHaveLength(2);
  });
});
