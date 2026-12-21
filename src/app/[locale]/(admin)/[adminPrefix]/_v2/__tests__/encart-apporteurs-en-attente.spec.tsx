import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ApporteursEnAttenteSection } from "../pilotage/ApporteursEnAttenteSection";

const rendre = (a: {
  personnes: number;
  plusAncienJours: number | null;
  dossiersAVerifier: number;
}) => renderToStaticMarkup(<ApporteursEnAttenteSection adminPrefix="gestion" apporteurs={a} />);

describe("encart « Apporteurs en attente »", () => {
  it("personne n'attend et aucun dossier à vérifier : « Personne n'attend de réponse. »", () => {
    const h = rendre({ personnes: 0, plusAncienJours: null, dossiersAVerifier: 0 });
    expect(h).toContain("Personne n&#x27;attend de réponse.");
    expect(h).not.toContain("à vérifier");
  });

  it("personne n'attend de réponse mais des dossiers sont à vérifier : l'encart le dit, avec le lien de la liste", () => {
    const h = rendre({ personnes: 0, plusAncienJours: null, dossiersAVerifier: 2 });
    expect(h).toContain("2 dossiers d&#x27;apporteurs sont à vérifier.");
    expect(h).toContain('href="/fr/gestion/apporteurs?onglet=a_verifier"');
  });

  it("un seul dossier : le singulier", () => {
    const h = rendre({ personnes: 3, plusAncienJours: 4, dossiersAVerifier: 1 });
    expect(h).toContain("1 dossier d&#x27;apporteur est à vérifier.");
    expect(h).toContain("personnes attendent une réponse");
  });
});
