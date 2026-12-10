import { describe, expect, it } from "vitest";
import {
  CRITERES_PHOTO,
  EXEMPLES_PHOTO,
  PHOTO_A_EVITER,
} from "@/features/apporteurs-reseau/page-equipe-regles";
import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import {
  controlerGroupesV2,
  evaluerIndexabilite,
  MINIMUMS_MA_PAGE_V2,
  ORDRE_AFFICHAGE_MA_PAGE_V2,
  QUESTIONNAIRE_VERSION_COURANTE,
  QUESTIONNAIRES,
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
  CASE_AFFICHER_VILLE_V2,
  schemaReponse,
  VERSION_MA_PAGE,
  type MembreIndexable,
} from "../index";

const ids = QUESTIONS_APPORTEUR_V2.map((x) => x.id);
const idsCommuns = QUESTIONS_COMMUNES_APPORTEUR_V2.map((x) => x.id);
const parId = (id: string) => QUESTIONS_APPORTEUR_V2.find((x) => x.id === id)!;

const minimale = {
  commun: {
    prenom: "Camille",
    presenteeComme: "collaboratrice",
    lieu: "Lyon",
    intitule: "Je fais connaître Axion-IA.com aux dirigeants du Rhône.",
    presentation: "p".repeat(300),
  },
  categorie: {
    etape_1_periode: "2009 – 2024",
    etape_1_texte: "Cheffe d'agence dans le négoce, à Vénissieux",
    secteur_1_nom: "Artisans du bâtiment",
    secteur_1_phrase: "Je connais leurs journées : chantier le matin, devis le soir.",
    chemin_ia: "c".repeat(120),
    pourquoi_axion: "p".repeat(80),
  },
  consentements: { publication: true, photo: true, linkedin: false },
};

describe("questionnaire v2 « Ma page »", () => {
  it("(a) ne contient ni promesse, ni premier_echange, ni apport, ni linkedin", () => {
    const tous = [...ids, ...idsCommuns];
    for (const retire of [
      "promesse",
      "premier_echange",
      "apport",
      "linkedin",
      "metier_precedent",
      "entreprises_connues",
    ]) {
      expect(tous).not.toContain(retire);
    }
  });

  it("(b) les nouvelles questions sont là", () => {
    expect(ids).toEqual(expect.arrayContaining(["chemin_ia", "region_aime", "etape_1_texte"]));
  });

  it("(c) marques d'indexation", () => {
    for (const n of [1, 2, 3, 4]) expect(parId(`etape_${n}_texte`).indexabilite).toBe("parcours");
    for (const n of [1, 2, 3]) expect(parId(`secteur_${n}_phrase`).indexabilite).toBe("exemple");
    expect(parId("chemin_ia").indexabilite).toBe("exemple");
  });

  it("(d) schéma : minimale acceptée, 'neutre' et linkedin refusés", () => {
    const schema = schemaReponse("apporteur", "v2")!;
    expect(schema.safeParse(minimale).success).toBe(true);
    expect(
      schema.safeParse({ ...minimale, commun: { ...minimale.commun, presenteeComme: "neutre" } })
        .success,
    ).toBe(false);
    expect(
      schema.safeParse({
        ...minimale,
        commun: { ...minimale.commun, linkedin: "https://www.linkedin.com/in/x" },
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        ...minimale,
        consentements: { publication: true, photo: true, linkedin: true },
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        ...minimale,
        categorie: { ...minimale.categorie, etape_1_texte: "court" },
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({ ...minimale, categorie: { ...minimale.categorie, zone: "" } }).success,
    ).toBe(true);
  });

  it("(e) controlerGroupesV2", () => {
    expect(controlerGroupesV2({ ...minimale.categorie, etape_2_periode: "2025" })).toEqual([
      "etape",
    ]);
    expect(controlerGroupesV2({ ...minimale.categorie, secteur_2_nom: "Santé" })).toEqual([]);
    expect(controlerGroupesV2({ ...minimale.categorie, secteur_1_phrase: "" })).toEqual([
      "secteur",
    ]);
    expect(
      controlerGroupesV2({ ...minimale.categorie, secteurs_choix: "Autre ; Commerce de détail" }),
    ).toContain("secteur_autre");
    expect(controlerGroupesV2(minimale.categorie)).toEqual([]);
    expect(controlerGroupesV2({})).toEqual(["etape", "secteur"]);
    expect(controlerGroupesV2({ ...minimale.categorie, etape_3_texte: " " })).toEqual([]);
    expect(controlerGroupesV2({ etape_1_periode: "x" })).toEqual(["etape", "secteur"]);
  });

  it("(f) aucune formule interdite dans les textes", () => {
    const textes: string[] = [
      CASE_AFFICHER_VILLE_V2.libelle,
      CASE_AFFICHER_VILLE_V2.aide,
      ...EXEMPLES_PHOTO,
      PHOTO_A_EVITER,
    ];
    for (const x of [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2]) {
      textes.push(x.libelle, x.aide ?? "", x.exemple ?? "", x.aEviter ?? "");
    }
    for (const t of textes) expect(formulesInterdites(t), t).toEqual([]);
    expect(textes.join(" ")).not.toMatch(/obligatoire|vous devez/i);
  });

  it("(g) la v1 est inchangée", () => {
    expect(QUESTIONNAIRE_VERSION_COURANTE).toBe("v1");
    expect(VERSION_MA_PAGE).toBe("v2");
    const v1 = QUESTIONNAIRES.apporteur.v1!.questions;
    expect(v1.map((x) => x.id)).toEqual([
      "metier_precedent",
      "entreprises_connues",
      "pourquoi_axion",
      "premier_echange",
      "promesse",
      "terrain_phrase",
      "terrain_temps_perdu",
      "terrain_comprendre",
      "reseaux",
    ]);
    expect(
      v1.every((x) => x.aide === undefined && x.groupe === undefined && x.min === undefined),
    ).toBe(true);
    expect(v1.find((x) => x.id === "promesse")!.libelle).toBe(
      "Ce que vous promettez à un dirigeant que vous rencontrez",
    );
  });

  it("(h) une fiche v2 minimale, à plat, compte 3 éléments", () => {
    const membre: MembreIndexable = {
      category: "apporteur",
      questionnaireVersion: "v2",
      photoKind: "reelle",
      photoConsentAt: new Date(),
      photoUrl256: "x.avif",
      bioMd: "p".repeat(300),
      skills: [],
      languages: [],
      categoryAnswers: minimale.categorie,
      linkedinUrl: null,
      linkedinConsentAt: null,
      websiteUrl: null,
    };
    const r = evaluerIndexabilite(membre);
    expect(r.elementsPropres).toBe(3);
    expect(r.indexable).toBe(true);
  });

  it("structure : ordre, répartition, tenue de la photo", () => {
    expect(new Set([...ids, ...idsCommuns]).size).toBe(ids.length + idsCommuns.length);
    expect([...ORDRE_AFFICHAGE_MA_PAGE_V2].sort()).toEqual([...ids, ...idsCommuns].sort());
    expect(idsCommuns).toEqual([
      "prenom",
      "presenteeComme",
      "lieu",
      "intitule",
      "presentation",
      "langues",
    ]);
    expect(parId("etape_1_texte").min).toBe(MINIMUMS_MA_PAGE_V2.parcours);
    expect(parId("etape_2_texte").obligatoire).toBe(false);
    expect(QUESTIONNAIRES.apporteur.v2!.questions).toBe(QUESTIONS_APPORTEUR_V2);
    expect(CRITERES_PHOTO.find((c) => c.id === "tenue")!.texte).toBe(
      "Une tenue professionnelle de votre choix.",
    );
    expect(EXEMPLES_PHOTO).toHaveLength(3);
  });
});
