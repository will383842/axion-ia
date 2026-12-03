/** Lot 39 — le format RÉEL de la version du contrat en base, et l'absence de lien avec la demande de page. */
import { describe, expect, it } from "vitest";

import { CONTRAT_VERSION } from "../contrat-v2";
import { peutDemanderSaPage } from "../page-equipe-regles";

describe("format de la version de contrat", () => {
  it("la version écrite à la signature est « 2.8 », sans « v »", () => {
    expect(CONTRAT_VERSION).toMatch(/^\d+\.\d+$/);
  });
});

describe("la demande de page ne dépend pas de la version du contrat", () => {
  it("un dossier signé peut demander sa page, sans information de version", () => {
    expect(peutDemanderSaPage({ statut: "signe", restreint: false, retireDuReseau: false })).toBe(
      true,
    );
  });
});
