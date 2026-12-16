// « Retirer ma page du site » depuis l'espace : savoir si une page provisoire est EN LIGNE pour ce dossier.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findUnique: h.findUnique } } }));

import { pageProvisoireEnLigne } from "../page-provisoire-espace";

beforeEach(() => vi.clearAllMocks());

describe("pageProvisoireEnLigne", () => {
  it("fiche provisoire visible sur la carte : oui", async () => {
    h.findUnique.mockResolvedValue({
      status: "provisoire",
      provisoireEnLigneAt: new Date(),
      showOnMap: true,
    });
    expect(await pageProvisoireEnLigne("A1")).toBe(true);
    expect(h.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { apporteurReseauId: "A1" } }),
    );
  });

  it("« Ma page » en cours (aperçu) : la page provisoire reste en ligne, donc retirable", async () => {
    h.findUnique.mockResolvedValue({
      status: "en_apercu",
      provisoireEnLigneAt: new Date(),
      showOnMap: true,
    });
    expect(await pageProvisoireEnLigne("A1")).toBe(true);
  });

  it.each([
    ["aucune fiche", null],
    ["page retirée", { status: "retire", provisoireEnLigneAt: null, showOnMap: false }],
    ["jamais mise en ligne", { status: "provisoire", provisoireEnLigneAt: null, showOnMap: true }],
    [
      "page validée (le geste existe déjà dans « Ma page web »)",
      { status: "publie", provisoireEnLigneAt: null, showOnMap: true },
    ],
  ])("%s : non", async (_nom, fiche) => {
    h.findUnique.mockResolvedValue(fiche);
    expect(await pageProvisoireEnLigne("A1")).toBe(false);
  });

  it("point de carte absent ou masqué : le retrait reste proposé tant que la page est en ligne", async () => {
    h.findUnique.mockResolvedValue({
      status: "provisoire",
      provisoireEnLigneAt: new Date(),
      showOnMap: false,
    });
    expect(await pageProvisoireEnLigne("A1")).toBe(true);
  });

  it("panne de lecture : non, sans exception", async () => {
    h.findUnique.mockRejectedValue(new Error("base absente"));
    expect(await pageProvisoireEnLigne("A1")).toBe(false);
  });
});
