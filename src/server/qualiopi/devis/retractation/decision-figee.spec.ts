/** Règles de délai des devis : lecture stricte de la décision figée (REFONTE-465). */
import { describe, expect, it } from "vitest";

import { figerDecision, lireDecisionFigee } from "./decision-figee";

const protegee = figerDecision({ lieu: "sur_place", effectif: 3, source: "saisie" });
const libre = figerDecision({ lieu: "a_distance", effectif: null, source: null });

describe("décision figée", () => {
  it("aller-retour, protégée ou non", () => {
    expect(protegee).toMatchObject({ protege: true, versionTexte: "1" });
    expect(libre).toMatchObject({ protege: false, versionTexte: null });
    for (const d of [protegee, libre]) {
      const metadata = JSON.parse(JSON.stringify({ autre: 1, retractation: d }));
      expect(lireDecisionFigee(metadata)).toEqual({ etat: "lue", decision: d });
    }
  });

  it.each([
    ["pas de métadonnées", null],
    ["métadonnées absentes", undefined],
    ["pas de clé", { autre: 1 }],
  ])("%s : absente", (_nom, metadata) => {
    expect(lireDecisionFigee(metadata)).toEqual({ etat: "absente" });
  });

  it.each([
    ["métadonnées en texte", "x"],
    ["métadonnées en liste", []],
    ["clé nulle", { retractation: null }],
    ["objet vide", { retractation: {} }],
    ["version inconnue", { retractation: { ...protegee, version: 2 } }],
    ["champ en plus", { retractation: { ...protegee, x: 1 } }],
    ["champ en moins", { retractation: { ...protegee, lieu: undefined } }],
    ["type faux", { retractation: { ...protegee, protege: "true" } }],
    ["effectif négatif", { retractation: { ...protegee, effectif: -1 } }],
    ["protégée sans version de texte", { retractation: { ...protegee, versionTexte: null } }],
    ["version de texte inconnue", { retractation: { ...protegee, versionTexte: "9" } }],
    [
      "décision qui contredit les faits",
      { retractation: { ...protegee, protege: false, versionTexte: null } },
    ],
  ])("%s : illisible", (_nom, metadata) => {
    expect(lireDecisionFigee(metadata)).toEqual({ etat: "illisible" });
  });
});

describe("figerDecision : effectif incohérent", () => {
  it.each([-1, 5.5, Number.NaN])("%s est rangé comme inconnu, sans exception", (effectif) => {
    expect(figerDecision({ lieu: "sur_place", effectif, source: "saisie" })).toMatchObject({
      effectif: null,
      effectifSource: null,
      protege: true,
      aConfirmer: true,
    });
  });
});
