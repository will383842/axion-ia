import { describe, expect, it } from "vitest";

import { reponsesV2DepuisV1 } from "../page-equipe-v1-vers-v2";

const V1 = {
  commun: {
    prenom: "Camille",
    lieu: "Lyon",
    intitule: "Je présente Axion-IA.com",
    presentation: "Une présentation.",
    langues: ["français", "anglais"],
    apport: "ignoré",
  },
  categorie: {
    metier_precedent: "Cheffe d'agence, 15 ans",
    entreprises_connues: "PME du négoce",
    pourquoi_axion: "Parce que.",
    premier_echange: "ne doit jamais être repris",
    promesse: "ne doit jamais être reprise",
    terrain_phrase: "Ils perdent du temps.",
    terrain_temps_perdu: "La saisie.",
    reseaux: "Club local",
  },
  consentements: { publication: true },
  clause: { version: "v1" },
};

describe("reponsesV2DepuisV1", () => {
  it("reprend commun, langues jointes, pourquoi_axion, terrain_*, reseaux", () => {
    const r = reponsesV2DepuisV1(V1);
    expect(r).toMatchObject({
      prenom: "Camille",
      lieu: "Lyon",
      intitule: "Je présente Axion-IA.com",
      presentation: "Une présentation.",
      langues: "français, anglais",
      pourquoi_axion: "Parce que.",
      terrain_phrase: "Ils perdent du temps.",
      terrain_temps_perdu: "La saisie.",
      reseaux: "Club local",
    });
  });

  it("metier_precedent → etape_1_texte ; entreprises_connues → secteur_1_phrase", () => {
    const r = reponsesV2DepuisV1(V1);
    expect(r["etape_1_texte"]).toBe("Cheffe d'agence, 15 ans");
    expect(r["secteur_1_phrase"]).toBe("PME du négoce");
  });

  it("promesse et premier_echange ne sont JAMAIS repris ; rien d'autre ne fuit", () => {
    const r = reponsesV2DepuisV1(V1);
    expect(r).not.toHaveProperty("promesse");
    expect(r).not.toHaveProperty("premier_echange");
    expect(r).not.toHaveProperty("apport");
    expect(Object.values(r).join("|")).not.toContain("jamais");
  });

  it("valeurs non texte ou absentes ignorées ; entrées inattendues = {}", () => {
    expect(
      reponsesV2DepuisV1({
        commun: { prenom: 3, lieu: "  ", langues: [1, "", "fr"], intitule: null },
        categorie: { reseaux: ["x"], terrain_phrase: {} },
      }),
    ).toEqual({ langues: "fr" });
    for (const v of [null, undefined, 4, "x", [], { commun: "x", categorie: [] }]) {
      expect(reponsesV2DepuisV1(v)).toEqual({});
    }
  });
});
