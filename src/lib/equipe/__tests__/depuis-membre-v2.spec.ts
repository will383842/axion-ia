import { describe, expect, it } from "vitest";
import { CAMILLE_V2 } from "../__fixtures__/camille-v2";
import type { FicheV2Fixture } from "../__fixtures__/camille-v2";
import { THOMAS_V2 } from "../__fixtures__/thomas-v2";
import { accordDe, ficheDepuisMembre, type MembrePublic } from "../depuis-membre";

const D = new Date("2026-11-01T10:00:00Z");

function membre(f: FicheV2Fixture, sur: Partial<MembrePublic> = {}): MembrePublic {
  return {
    slug: f.prenom.toLowerCase(),
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: f.jobTitle,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: f.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: f.ville.toLowerCase(),
    afficherVille: true,
    departmentCode: f.departementCode,
    locationLabel: f.ville,
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  };
}

function avecCategorie(f: FicheV2Fixture, ajouts: Record<string, string>): MembrePublic {
  return membre(f, {
    categoryAnswers: {
      commun: f.categoryAnswers.commun,
      categorie: { ...f.categoryAnswers.categorie, ...ajouts },
    },
  });
}

describe("ficheDepuisMembre : contenu v2", () => {
  it("camille-v2 : contenu complet, accord f ; thomas-v2 : accord m", () => {
    const c = ficheDepuisMembre(membre(CAMILLE_V2), {
      arriveeLe: new Date("2026-12-14T10:00:00Z"),
    });
    expect(c.fiche.accord).toBe("f");
    const v2 = c.contenu.v2!;
    expect(v2.intitule).toBe(CAMILLE_V2.jobTitle);
    expect(v2.presentation).toBe(CAMILLE_V2.bioMd);
    expect(v2.etapes).toHaveLength(2);
    expect(v2.secteurs).toHaveLength(2);
    expect(v2.citations).toEqual([CAMILLE_V2.categoryAnswers.categorie["terrain_phrase"]]);
    expect(v2.arrivee?.moisAnnee).toBe("décembre 2026");
    expect(v2.regionSlug).toBe("auvergne-rhone-alpes");
    expect(v2.regionNom).toBe("Auvergne-Rhône-Alpes");
    const t = ficheDepuisMembre(membre(THOMAS_V2));
    expect(t.fiche.accord).toBe("m");
    expect(t.contenu.v2!.etapes).toHaveLength(4);
    expect(t.contenu.v2!.secteurs).toHaveLength(3);
    expect(t.contenu.v2!.citations).toHaveLength(3);
    expect(t.contenu.v2!.langues).toEqual(["anglais", "espagnol"]);
    expect(t.contenu.v2!.arrivee).toBeUndefined();
  });

  it("accordDe : valeur inconnue ou absente → n", () => {
    expect(accordDe({ categoryAnswers: null })).toBe("n");
    expect(accordDe({ categoryAnswers: { commun: { presenteeComme: "x" } } })).toBe("n");
  });

  it("réponse vide : champ absent ; période sans texte : étape absente", () => {
    const m = avecCategorie(THOMAS_V2, { region_aime: "", etape_2_texte: "", chemin_ia: "  " });
    const v2 = ficheDepuisMembre(m).contenu.v2!;
    expect(v2.regionAime).toBeUndefined();
    expect(v2.cheminIa).toBeUndefined();
    expect(v2.etapes).toHaveLength(3);
    expect(v2.etapes.map((e) => e.periode)).not.toContain("2008 – 2012");
  });

  it("le texte en vigueur est prioritaire sur la réponse brute", () => {
    const v2 = ficheDepuisMembre(membre(THOMAS_V2), {
      textes: { etape_2_texte: "Chef d'équipe sur une grande plateforme de distribution." },
    }).contenu.v2!;
    expect(v2.etapes[1]!.texte).toBe("Chef d'équipe sur une grande plateforme de distribution.");
    expect(v2.etapes[1]!.periode).toBe("2008 – 2012");
  });

  it("textes.terrain_phrase et période améliorée sont ignorés : toujours le brut", () => {
    const v2 = ficheDepuisMembre(membre(THOMAS_V2), {
      textes: { terrain_phrase: "Version améliorée", etape_1_periode: "1999" },
    }).contenu.v2!;
    expect(v2.citations[0]).toBe(THOMAS_V2.categoryAnswers.categorie["terrain_phrase"]);
    expect(v2.etapes[0]!.periode).toBe("2012 – 2024");
  });

  it("un texte avec « 100 € » est écarté", () => {
    const v2 = ficheDepuisMembre(
      avecCategorie(THOMAS_V2, { chemin_ia: "Une formation à 100 € pour tous." }),
    ).contenu.v2!;
    expect(v2.cheminIa).toBeUndefined();
  });

  it("Grenoble : texte libre nommant Grenoble gardé pour une fiche de Grenoble, écarté ailleurs", () => {
    const grenoble = ficheDepuisMembre(
      membre(CAMILLE_V2, {
        citySlug: "grenoble",
        locationLabel: "Grenoble",
        departmentCode: "38",
        categoryAnswers: {
          commun: CAMILLE_V2.categoryAnswers.commun,
          categorie: { ...CAMILLE_V2.categoryAnswers.categorie, zone: "Grenoble et ses environs" },
        },
      }),
    ).contenu.v2!;
    expect(grenoble.zone).toBe("Grenoble et ses environs");
    const lyon = ficheDepuisMembre(avecCategorie(CAMILLE_V2, { zone: "Lyon et Grenoble" })).contenu
      .v2!;
    expect(lyon.zone).toBeUndefined();
  });

  it("promesse, premier_echange, apport, metier_precedent ne sont jamais lus", () => {
    const m = avecCategorie(CAMILLE_V2, {
      promesse: "SECRET-PROMESSE",
      premier_echange: "SECRET-ECHANGE",
      apport: "SECRET-APPORT",
      metier_precedent: "SECRET-METIER",
    });
    expect(JSON.stringify(ficheDepuisMembre(m).contenu.v2)).not.toMatch(/SECRET-/);
  });

  it("fiche v1 : contenu.v2 absent, accord choisi appliqué", () => {
    const c = ficheDepuisMembre(membre(CAMILLE_V2, { questionnaireVersion: "v1" }));
    expect(c.contenu.v2).toBeUndefined();
    expect(c.fiche.accord).toBe("f");
  });

  it("autre catégorie : contenu.v2 absent", () => {
    expect(
      ficheDepuisMembre(membre(CAMILLE_V2, { category: "specialiste_ia" })).contenu.v2,
    ).toBeUndefined();
  });

  it("ville masquée : villeIndexee = null", () => {
    const c = ficheDepuisMembre(membre(CAMILLE_V2, { afficherVille: false, citySlug: "lyon" }))
      .contenu.v2!;
    expect(c.villeIndexee).toBeNull();
  });

  it("ville publique et indexée : villeIndexee porte la ville et la région", () => {
    const c = ficheDepuisMembre(membre(CAMILLE_V2, { citySlug: "lyon" })).contenu.v2!;
    expect(c.villeIndexee).toEqual({ slug: "lyon", regionSlug: c.regionSlug });
  });

  it("annee tirée de « 2009 – 2024 » = 2009 ; sans nombre → absente", () => {
    const v2 = ficheDepuisMembre(avecCategorie(CAMILLE_V2, { etape_2_periode: "Il y a longtemps" }))
      .contenu.v2!;
    expect(v2.etapes[0]!.annee).toBe(2009);
    expect(v2.etapes[1]!.annee).toBeUndefined();
  });
});
