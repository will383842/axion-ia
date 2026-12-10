import { describe, expect, it } from "vitest";

import {
  ACCEPTATIONS,
  LIBELLE_ART_4_5_AVANT_2_8,
  LIBELLE_ART_4_5_DEPUIS_2_11,
  estDepuis2_11,
  texteAcceptation,
} from "../regles-dossier";

describe("case « art. 4.5 » selon la version du contrat signé", () => {
  it("2.9 et 2.10 gardent le texte courant ; 2.11 et après lisent la réservation", () => {
    const courant = ACCEPTATIONS.find((a) => a.cle === "art_4_5")?.texte;
    expect(texteAcceptation("art_4_5", "2.8")).toBe(courant);
    expect(texteAcceptation("art_4_5", "2.9")).toBe(courant);
    expect(texteAcceptation("art_4_5", "2.10")).toBe(courant);
    expect(texteAcceptation("art_4_5", "2.11")).toBe(LIBELLE_ART_4_5_DEPUIS_2_11);
    expect(texteAcceptation("art_4_5", "2.12")).toBe(LIBELLE_ART_4_5_DEPUIS_2_11);
    expect(texteAcceptation("art_4_5", "3.0")).toBe(LIBELLE_ART_4_5_DEPUIS_2_11);
    expect(texteAcceptation("art_4_5", "2.6")).toBe(LIBELLE_ART_4_5_AVANT_2_8);
    expect(LIBELLE_ART_4_5_DEPUIS_2_11).toContain("validation par la réservation d'un rendez-vous");
    expect(LIBELLE_ART_4_5_DEPUIS_2_11).not.toContain("premier rendez-vous tenu");
    expect(LIBELLE_ART_4_5_DEPUIS_2_11).not.toContain("!");
  });

  it("les autres cases ne changent pas, quelle que soit la version", () => {
    for (const a of ACCEPTATIONS.filter((x) => x.cle !== "art_4_5"))
      expect(texteAcceptation(a.cle, "2.11")).toBe(a.texte);
  });

  it("estDepuis2_11 compare par composantes", () => {
    expect(estDepuis2_11("2.9")).toBe(false);
    expect(estDepuis2_11("2.10")).toBe(false);
    expect(estDepuis2_11("2.11")).toBe(true);
    expect(estDepuis2_11("3")).toBe(true);
  });
});
