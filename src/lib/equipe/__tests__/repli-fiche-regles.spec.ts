import { describe, expect, it } from "vitest";

import {
  CIBLE_REPLI,
  cibleContactActif,
  LIGNE_REPLI,
  natureRepli,
  slugBienForme,
} from "../repli-fiche-regles";

const ligne = (
  status: string,
  withdrawnBy: string | null,
  erasureRequestedAt: Date | null = null,
) => ({
  status,
  withdrawnBy,
  erasureRequestedAt,
});

describe("règles du renvoi d'une fiche", () => {
  it("cibles exactes", () => {
    expect(CIBLE_REPLI).toBe("/fr/contact?depuis=relais-equipe#formulaire");
    expect(cibleContactActif("marie-lyon")).toBe("/fr/contact?depuis=equipe-marie-lyon#formulaire");
    expect(LIGNE_REPLI).toBe(
      "Votre message arrive directement chez Axion-IA.com, qui vous répond.",
    );
  });

  it.each([
    ["fin_contrat", "definitif"],
    ["demission", "definitif"],
    ["purge", "definitif"],
    ["personne", "temporaire"],
    ["blocage", "temporaire"],
    ["admin", "temporaire"],
    ["retrait_reseau", "temporaire"],
    ["valeur-inconnue", "temporaire"],
  ])("ligne retirée par « %s » → %s", (motif, attendu) => {
    expect(natureRepli({ ligne: ligne("retire", motif), empreinte: false })).toBe(attendu);
  });

  it("retirée sans motif → temporaire", () => {
    expect(natureRepli({ ligne: ligne("retire", null), empreinte: false })).toBe("temporaire");
  });

  it("effacement demandé → définitif, même sans statut retiré", () => {
    expect(natureRepli({ ligne: ligne("publie", null, new Date()), empreinte: false })).toBe(
      "definitif",
    );
  });

  it("jamais publiée → temporaire, même avec un motif de fin", () => {
    expect(natureRepli({ ligne: ligne("a_valider", "fin_contrat"), empreinte: false })).toBe(
      "temporaire",
    );
  });

  it("aucune ligne : empreinte → définitif, sinon temporaire", () => {
    expect(natureRepli({ ligne: null, empreinte: true })).toBe("definitif");
    expect(natureRepli({ ligne: null, empreinte: false })).toBe("temporaire");
  });

  it("forme du slug", () => {
    expect(slugBienForme("marie-lyon")).toBe(true);
    expect(slugBienForme("Marie")).toBe(false);
    expect(slugBienForme("")).toBe(false);
    expect(slugBienForme("a".repeat(121))).toBe(false);
  });
});
