/** Règles de délai des devis : lecture stricte de la décision figée (REFONTE-465). */
import { afterEach, describe, expect, it, vi } from "vitest";

import { LIEUX_SIGNATURE } from "./decision";
import { figerDecision, lireDecisionFigee, VERSIONS_TEXTE_CONNUES } from "./decision-figee";
import { VERSION_TEXTE_DROIT_DE_RENONCER } from "./textes";

const protegee = figerDecision({
  lieu: "sur_place",
  effectif: 3,
  source: "saisie",
  remisEnRendezVous: false,
});
const libre = figerDecision({
  lieu: "a_distance",
  effectif: null,
  source: null,
  remisEnRendezVous: false,
});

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
    expect(
      figerDecision({ lieu: "sur_place", effectif, source: "saisie", remisEnRendezVous: false }),
    ).toMatchObject({
      effectif: null,
      effectifSource: null,
      protege: true,
      aConfirmer: true,
    });
  });
});

/** Décisions version 1 telles qu'elles sont rangées : écrites en dur, à ne pas régénérer. */
const V1 = {
  protegee:
    '{"version":1,"lieu":"sur_place","effectif":5,"effectifSource":"saisie","protege":true,"aConfirmer":false,"versionTexte":"1"}',
  nonProtegee:
    '{"version":1,"lieu":"sur_place","effectif":10,"effectifSource":"insee","protege":false,"aConfirmer":false,"versionTexte":null}',
  aConfirmer:
    '{"version":1,"lieu":"inconnu","effectif":9,"effectifSource":"insee","protege":true,"aConfirmer":true,"versionTexte":"1"}',
};

const lire = (json: string) => lireDecisionFigee({ retractation: JSON.parse(json) });

describe("décisions version 1 écrites en dur", () => {
  it.each(Object.entries(V1))("%s : lue", (_nom, json) => {
    expect(lire(json)).toEqual({ etat: "lue", decision: JSON.parse(json) });
  });

  it.each([
    ["aConfirmer seul", V1.protegee, { aConfirmer: true }],
    ["protege seul", V1.protegee, { protege: false }],
    ["versionTexte seul (retirée)", V1.protegee, { versionTexte: null }],
    ["versionTexte seul (ajoutée)", V1.nonProtegee, { versionTexte: "1" }],
  ])("%s faussé : illisible", (_nom, json, faux) => {
    expect(lire(JSON.stringify({ ...JSON.parse(json), ...faux }))).toEqual({ etat: "illisible" });
  });

  it("la version courante du texte fait partie des versions connues", () => {
    expect(VERSIONS_TEXTE_CONNUES).toContain(VERSION_TEXTE_DROIT_DE_RENONCER);
    expect(VERSIONS_TEXTE_CONNUES).toContain("1");
  });

  it("figer puis relire : toutes les combinaisons", () => {
    for (const lieu of LIEUX_SIGNATURE) {
      for (const effectif of [null, 0, 5, 6, 9, 10]) {
        for (const source of ["saisie", "insee", null] as const) {
          const d = figerDecision({ lieu, effectif, source, remisEnRendezVous: false });
          expect(lireDecisionFigee({ retractation: d })).toEqual({ etat: "lue", decision: d });
        }
      }
    }
  });
});

describe("les décisions anciennes ne dépendent pas des règles ni du texte du jour", () => {
  afterEach(() => {
    vi.doUnmock("./decision");
    vi.doUnmock("./textes");
    vi.resetModules();
  });

  it("règles du jour changées : la version 1 reste lue", async () => {
    vi.resetModules();
    vi.doMock("./decision", async (original) => ({
      ...(await original<typeof import("./decision")>()),
      deciderRetractation: () => ({ protege: false, aConfirmer: false, lieu: "a_distance" }),
    }));
    const m = await import("./decision-figee");
    expect(m.lireDecisionFigee({ retractation: JSON.parse(V1.protegee) }).etat).toBe("lue");
  });

  it("texte du jour changé : la version de texte 1 reste lue", async () => {
    vi.resetModules();
    vi.doMock("./textes", async (original) => ({
      ...(await original<typeof import("./textes")>()),
      VERSION_TEXTE_DROIT_DE_RENONCER: "2",
    }));
    const m = await import("./decision-figee");
    expect(m.lireDecisionFigee({ retractation: JSON.parse(V1.protegee) }).etat).toBe("lue");
  });
});
