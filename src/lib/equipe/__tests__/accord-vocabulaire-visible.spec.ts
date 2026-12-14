/**
 * ZE-C B3 : l'accord de publication de « Ma page » est vu par la personne : ni « indépendant »,
 * ni « apporteur d'affaires », ni aucun mot de la garde publique. (Sur la page Rejoindre,
 * « indépendant » reste permis : exception de recrutement, hors de ce test.)
 */
import { describe, expect, it } from "vitest";

import { ACCORD_PAGE_V2_TEXTE } from "../donnees/consentements";
import { motsInterdits } from "../garde-independance";

describe("accord de « Ma page » : vocabulaire visible", () => {
  it("ne contient ni « indépendant » ni « apporteur d'affaires »", () => {
    expect(ACCORD_PAGE_V2_TEXTE).not.toMatch(/ind[ée]pendan/i);
    expect(ACCORD_PAGE_V2_TEXTE).not.toMatch(/apporteurs?\s+d['’]affaires/i);
  });
  it("passe la garde du vocabulaire public (« réseaux sociaux » : texte de la personne, permis)", () => {
    expect(motsInterdits(ACCORD_PAGE_V2_TEXTE, "public", { texteDePersonne: true })).toEqual([]);
  });
  it("parle de collaboratrice ou de collaborateur, sans « ! »", () => {
    expect(ACCORD_PAGE_V2_TEXTE).toMatch(/collaboratrice ou de collaborateur/);
    expect(ACCORD_PAGE_V2_TEXTE).not.toContain("!");
  });
});
