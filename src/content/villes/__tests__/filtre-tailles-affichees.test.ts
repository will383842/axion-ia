import { describe, expect, it } from "vitest";

import { filtrerTarifsParTailleAffichee } from "../filtre-tailles-affichees";

const tarif = (sizeLabel: string) => ({ sizeLabel, price: "Sur devis", detail: "x" });

describe("filtrerTarifsParTailleAffichee", () => {
  it("retire ETI et Grande entreprise, garde TPE et PME (FR)", () => {
    const entree = [tarif("TPE"), tarif("PME"), tarif("ETI"), tarif("Grande entreprise")];
    expect(filtrerTarifsParTailleAffichee(entree).map((t) => t.sizeLabel)).toEqual(["TPE", "PME"]);
  });

  it("retire les variantes EN et les libellés avec précision entre parenthèses", () => {
    const entree = [
      tarif("Micro-business"),
      tarif("SME"),
      tarif("Mid-cap"),
      tarif("Large enterprise"),
      tarif("ETI (250-4 999 collab)"),
      tarif("Grande entreprise (5 000+ collab)"),
      tarif("Mid-cap (250-4,999 staff)"),
      tarif("Large enterprise (5,000+ staff)"),
      tarif("Grand groupe"),
      tarif("GE"),
      tarif("  eti "),
    ];
    expect(filtrerTarifsParTailleAffichee(entree).map((t) => t.sizeLabel)).toEqual([
      "Micro-business",
      "SME",
    ]);
  });

  it("garde les libellés TPE/PME avec précision", () => {
    const entree = [tarif("TPE (< 10 collab)"), tarif("PME (10-249 collab)")];
    expect(filtrerTarifsParTailleAffichee(entree)).toHaveLength(2);
  });

  it("ne modifie pas l'entrée et renvoie [] si tout est retiré", () => {
    const entree = Object.freeze([tarif("ETI")]);
    expect(filtrerTarifsParTailleAffichee(entree)).toEqual([]);
    expect(entree).toHaveLength(1);
  });
});
