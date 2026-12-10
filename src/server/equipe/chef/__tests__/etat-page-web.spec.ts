import { describe, expect, it, vi } from "vitest";

import { etatPageWebDe, lireEtatPageWeb } from "../etat-page-web";

describe("lireEtatPageWeb (nom et chemin stables, lus par le design V10)", () => {
  it.each([
    [null, "a_remplir"],
    [{ status: "brouillon" }, "a_remplir"],
    [{ status: "en_apercu" }, "a_remplir"],
    [{ status: "en_preparation" }, "agents_preparent"],
    [{ status: "a_valider" }, "validation_axion"],
    [{ status: "publie" }, "en_ligne"],
    [{ status: "retire" }, "retiree"],
    [{ status: "brouillon", withdrawnAt: new Date() }, "retiree"],
  ] as const)("fiche %j → %s", (fiche, attendu) => {
    expect(etatPageWebDe(fiche)).toBe(attendu);
  });

  it("la fiche la plus avancée du dossier gagne ; un autre dossier n'est jamais lu", async () => {
    const findMany = vi
      .fn()
      .mockResolvedValue([{ status: "retire", withdrawnAt: new Date() }, { status: "a_valider" }]);
    const etat = await lireEtatPageWeb("d1", { teamMember: { findMany } } as never);
    expect(etat).toBe("validation_axion");
    expect(findMany.mock.calls[0]![0].where).toEqual({
      apporteurReseauId: "d1",
      erasureRequestedAt: null,
    });
  });

  it("aucune fiche : « a_remplir »", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    expect(await lireEtatPageWeb("d1", { teamMember: { findMany } } as never)).toBe("a_remplir");
  });
});
