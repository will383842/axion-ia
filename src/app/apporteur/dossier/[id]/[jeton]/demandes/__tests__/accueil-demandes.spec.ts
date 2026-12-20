// @vitest-environment node
// [DEM-1e] Le lien et l'encart de l'accueil : seulement interrupteur allumé, jamais un nombre.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ interrupteur: vi.fn(), compte: vi.fn(), offres: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { teamMemberDemande: { count: h.compte, findMany: h.offres } },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "equipe.fenetre_rappel" },
  interrupteurEquipeActif: h.interrupteur,
}));

import { lireAccueilDemandes } from "../lecture";

const NOW = new Date("2026-12-07T09:53:00Z");
const AUCUNE_OFFRE = { offresEnCours: 0, offreLimite: null };

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.compte.mockResolvedValue(0);
  h.offres.mockResolvedValue([]);
});

describe("lireAccueilDemandes [DEM-1e]", () => {
  it("interrupteur éteint → ni lien ni encart, aucune lecture", async () => {
    h.interrupteur.mockResolvedValue(false);
    expect(await lireAccueilDemandes("a", NOW)).toEqual({
      lien: false,
      fenetreOuverte: false,
      ...AUCUNE_OFFRE,
    });
    expect(h.compte).not.toHaveBeenCalled();
  });

  it("allumé, aucune fenêtre ouverte → le lien seulement", async () => {
    expect(await lireAccueilDemandes("a", NOW)).toEqual({
      lien: true,
      fenetreOuverte: false,
      ...AUCUNE_OFFRE,
    });
  });

  it("allumé, une fenêtre ouverte → lien et encart ; la requête ne compte que les fenêtres ouvertes", async () => {
    h.compte.mockResolvedValue(2);
    expect(await lireAccueilDemandes("a", NOW)).toEqual({
      lien: true,
      fenetreOuverte: true,
      ...AUCUNE_OFFRE,
    });
    expect(h.compte.mock.calls[0]![0].where).toEqual({
      apporteurId: "a",
      informe: "avec_coordonnees",
      transmiseAt: { not: null },
      fenetreRappelFinAt: { gt: NOW },
      repriseAt: null,
      rappelPersonneAt: null,
      rappelAxionAt: null,
    });
  });

  it("erreur de lecture (colonne absente…) → ni lien ni encart, sans exception", async () => {
    h.compte.mockRejectedValue(Object.assign(new Error("x"), { code: "P2022" }));
    expect(await lireAccueilDemandes("a", NOW)).toEqual({
      lien: false,
      fenetreOuverte: false,
      ...AUCUNE_OFFRE,
    });
  });
});

describe("lireAccueilDemandes : offres de priorité en cours", () => {
  it("compte les offres ouvertes et rend l'heure limite de la plus proche, même interrupteur de fenêtre éteint", async () => {
    h.interrupteur.mockResolvedValue(false);
    h.offres.mockResolvedValue([
      { gardeJusquAt: new Date("2026-12-07T16:30:00Z") },
      { gardeJusquAt: new Date("2026-12-08T09:00:00Z") },
    ]);
    const r = await lireAccueilDemandes("a", NOW);
    expect(r).toMatchObject({ lien: false, offresEnCours: 2, offreLimite: "17 h 30" });
    const w = h.offres.mock.calls[0]![0];
    expect(w.where).toMatchObject({
      apporteurId: "a",
      regime: "garde_v3",
      promesseClientAt: { not: null },
      rappelPersonneAt: null,
      repriseAt: null,
      gardeJusquAt: { gt: NOW },
    });
    expect(w.select).toEqual({ gardeJusquAt: true });
  });

  it("lecture en erreur : aucune offre, sans exception", async () => {
    h.offres.mockRejectedValue(new Error("base"));
    expect(await lireAccueilDemandes("a", NOW)).toEqual({
      lien: true,
      fenetreOuverte: false,
      ...AUCUNE_OFFRE,
    });
  });
});
