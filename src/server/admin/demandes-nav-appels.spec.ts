/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  consoleAppels: false,
  garde: false,
  lireFileAppels: vi.fn(),
  compterGardesAFaire: vi.fn(async () => ({ aAppeler: 3 })),
  lectures: [] as string[][],
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    fenetreRappel: "equipe.fenetre_rappel",
    consoleAppels: "equipe.console_appels",
    gardeDemandes: "equipe.garde_demandes",
  },
  interrupteurEquipeActif: async (cle: string) => {
    h.lectures.push([cle]);
    return false;
  },
  lireInterrupteursEquipe: async (cles: string[]) => {
    h.lectures.push(cles);
    return Object.fromEntries(
      cles.map((c) => [
        c,
        {
          actif:
            (c === "equipe.console_appels" && h.consoleAppels) ||
            (c === "equipe.garde_demandes" && h.garde),
        },
      ]),
    );
  },
}));
vi.mock("@/server/equipe/demandes/file-appels", () => ({ lireFileAppels: h.lireFileAppels }));
vi.mock("@/server/equipe/demandes/suivi-garde", () => ({
  compterGardesAFaire: h.compterGardesAFaire,
}));
vi.mock("@/server/equipe/demandes/console", () => ({
  compterPastilleDemandes: async () => 4,
}));

import { compterDemandesNav, viderCachePastilleAppels } from "./demandes-nav-counts";

const db = {} as never;
const NOW = new Date("2026-12-08T15:40:00Z");

beforeEach(() => {
  h.consoleAppels = false;
  h.garde = false;
  h.lectures = [];
  vi.clearAllMocks();
  viderCachePastilleAppels();
});

describe("pastille « Demandes reçues » alignée sur l'écran [console appels]", () => {
  it("allumé : le nombre de cartes « À appeler » (tests exclus), dont les heures dépassées", async () => {
    h.consoleAppels = true;
    h.garde = true;
    h.lireFileAppels.mockResolvedValue({ nombreAAppeler: 5, nombreDepasses: 2 });
    expect(await compterDemandesNav(NOW, db)).toEqual({ maintenant: 5, nonRecontactes: 2 });
    // Ni l'ancien compte ni le compte des offres ne s'ajoutent : l'écran seul fait foi.
    expect(h.compterGardesAFaire).not.toHaveBeenCalled();
  });

  it("éteint : ancien calcul, la file d'appels n'est jamais lue", async () => {
    h.garde = true;
    expect(await compterDemandesNav(NOW, db)).toEqual({ maintenant: 7, nonRecontactes: 3 });
    expect(h.lireFileAppels).not.toHaveBeenCalled();
  });

  it("éteint : aucune lecture d'interrupteur de plus qu'avant (une pour la fenêtre, une pour la garde et l'écran)", async () => {
    await compterDemandesNav(NOW, db);
    expect(h.lectures).toHaveLength(2);
    expect(h.lectures.flat().filter((c) => c === "equipe.console_appels")).toHaveLength(1);
  });

  it("allumé et lecture en erreur : repli sur l'ancien calcul, jamais d'exception", async () => {
    h.consoleAppels = true;
    h.lireFileAppels.mockRejectedValue(new Error("base"));
    await expect(compterDemandesNav(NOW, db)).resolves.toEqual({
      maintenant: 4,
      nonRecontactes: 0,
    });
  });

  it("allumé et lecture en erreur : l'écran qui le demande reçoit l'erreur, pas un autre nombre", async () => {
    h.consoleAppels = true;
    h.lireFileAppels.mockRejectedValue(new Error("base muette"));
    await expect(compterDemandesNav(NOW, db, { propagerPanne: true })).rejects.toThrow(
      "base muette",
    );
  });
});

describe("pastille : cache court et un seul calcul de l'ancien compte", () => {
  it("allumé : deux affichages à moins de 30 s ne lisent la file qu'une fois ; passé 30 s, elle est relue", async () => {
    h.consoleAppels = true;
    h.lireFileAppels.mockResolvedValue({ nombreAAppeler: 5, nombreDepasses: 2 });
    await compterDemandesNav(NOW, db);
    await compterDemandesNav(new Date(NOW.getTime() + 10_000), db);
    expect(h.lireFileAppels).toHaveBeenCalledTimes(1);
    await compterDemandesNav(new Date(NOW.getTime() + 31_000), db);
    expect(h.lireFileAppels).toHaveBeenCalledTimes(2);
  });
  it("une lecture en erreur n'est pas mise en cache", async () => {
    h.consoleAppels = true;
    h.lireFileAppels.mockRejectedValueOnce(new Error("base"));
    await compterDemandesNav(NOW, db);
    h.lireFileAppels.mockResolvedValue({ nombreAAppeler: 1, nombreDepasses: 0 });
    expect(await compterDemandesNav(NOW, db)).toEqual({ maintenant: 1, nonRecontactes: 0 });
  });
});
