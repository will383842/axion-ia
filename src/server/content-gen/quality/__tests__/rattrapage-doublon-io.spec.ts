/**
 * AUD-L6-SUITES-DOUBLON — rejeu du contrôle de doublon à la publication et alerte quotidienne.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  jobFindUnique: vi.fn(),
  chercher: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenJob: { findUnique: h.jobFindUnique } } }));
vi.mock("@/server/content-gen/plan-365/controle-doublon-io", () => ({
  chercherDoublonSujet: h.chercher,
}));

import { alerterDoublonEnPanne, rejouerDoublonSujet } from "../rattrapage-doublon-io";

const creeLe = new Date("2026-12-20T08:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.jobFindUnique.mockResolvedValue({ createdAt: creeLe });
  h.chercher.mockResolvedValue(null);
});

describe("rejouerDoublonSujet", () => {
  const entree = { jobId: "j1", titre: "Budget IA", sortie: { primaryKeyword: "budget ia" } };

  it("mêmes règles qu'à la publication, en levant sur panne", async () => {
    expect(await rejouerDoublonSujet(entree)).toBeNull();
    expect(h.chercher).toHaveBeenCalledWith({
      titre: "Budget IA",
      motCle: "budget ia",
      jobId: "j1",
      jobCreeLe: creeLe,
      horsBlog: "signaler",
      surPanne: "lever",
    });
  });
  it("doublon : rend son détail", async () => {
    h.chercher.mockResolvedValue({ detail: "titre proche" });
    expect(await rejouerDoublonSujet(entree)).toEqual({ detail: "titre proche" });
  });
  it("job introuvable ou lecture en panne : lève", async () => {
    h.jobFindUnique.mockResolvedValue(null);
    await expect(rejouerDoublonSujet(entree)).rejects.toThrow();
    h.jobFindUnique.mockResolvedValue({ createdAt: creeLe });
    h.chercher.mockRejectedValue(new Error("base"));
    await expect(rejouerDoublonSujet(entree)).rejects.toThrow("base");
  });
});

describe("alerterDoublonEnPanne", () => {
  function monde(envoi: boolean) {
    const marqueurs = new Set<string>();
    const envoyer = vi.fn(async (_t: string) => envoi);
    return {
      envoyer,
      marqueurs,
      deps: {
        maintenant: () => new Date("2026-12-23T23:30:00Z"),
        poserMarqueur: async (cle: string) =>
          marqueurs.has(cle) ? false : (marqueurs.add(cle), true),
        libererMarqueur: async (cle: string) => void marqueurs.delete(cle),
        envoyer,
      },
    };
  }

  it("au plus une alerte par jour de Paris", async () => {
    const m = monde(true);
    await alerterDoublonEnPanne(m.deps);
    await alerterDoublonEnPanne(m.deps);
    expect(m.envoyer).toHaveBeenCalledTimes(1);
    expect([...m.marqueurs]).toEqual(["alerte-doublon-en-panne:2026-12-24"]);
  });
  it("envoi raté : marqueur libéré ; panne Redis : ne lève pas", async () => {
    const m = monde(false);
    await alerterDoublonEnPanne(m.deps);
    expect(m.marqueurs.size).toBe(0);
    await expect(
      alerterDoublonEnPanne({
        ...m.deps,
        poserMarqueur: async () => {
          throw new Error("redis");
        },
      }),
    ).resolves.toBeUndefined();
  });
});
