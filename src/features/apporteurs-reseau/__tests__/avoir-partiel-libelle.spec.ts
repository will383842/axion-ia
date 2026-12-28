import { describe, expect, it } from "vitest";

import { lignesAvoir } from "../autofacture-donnees";

const reprise = {
  id: "r",
  activite: "formation",
  palier: null,
  parrainage: false,
  montantCents: -1_000,
  statut: "reprise",
};

describe("libellé d'une ligne d'avoir", () => {
  it("sans précision : la reprise d'une commission déjà versée, comme avant", () => {
    expect(lignesAvoir([reprise])[0]!.designation).toContain("déjà versée");
  });

  it("réduction avant versement : la pièce ne dit pas que la somme a été versée", () => {
    const [ligne] = lignesAvoir([reprise], "Réduction avant versement");
    expect(ligne).toEqual({ designation: "Réduction avant versement", montantHtCents: 1_000 });
  });
});
