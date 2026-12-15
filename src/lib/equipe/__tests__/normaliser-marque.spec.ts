import { describe, expect, it } from "vitest";

import { champsFicheSchema } from "../console/schemas";
import { champsTypeSchema } from "../console/types-schemas";
import { normaliserMarque } from "../normaliser-marque";
import { motsInterdits } from "../garde-independance";
import {
  contientInterditV3,
  metaSeoV3,
  titreSeoV3,
  TITRE_V3_MAX,
  META_V3_MAX,
} from "../titre-meta-v3";
import { ficheDepuisMembre, type MembrePublic } from "../depuis-membre";

describe("normaliserMarque", () => {
  it.each([
    ["avec Axion-IA, je vous accompagne", "avec Axion-IA.com, je vous accompagne"],
    ["Axion-IA est là.", "Axion-IA.com est là."],
    ["Merci à Axion-IA", "Merci à Axion-IA.com"],
    ["AXION-IA et axion-ia", "Axion-IA.com et Axion-IA.com"],
  ])("corrige : %s", (e, s) => expect(normaliserMarque(e)).toBe(s));

  it.each([
    "Axion-IA.com",
    "Voir https://axion-ia.com/fr/equipe",
    "Écrire à contact@axion-ia.com",
    "Axion IA SAS, raison sociale",
    "logo axion-ia.png",
  ])("laisse intact : %s", (e) => expect(normaliserMarque(e)).toBe(e));

  it("idempotente : jamais .com.com", () => {
    const une = normaliserMarque("Axion-IA et Axion-IA.com");
    expect(une).toBe("Axion-IA.com et Axion-IA.com");
    expect(normaliserMarque(une)).toBe(une);
    expect(normaliserMarque(une)).not.toContain(".com.com");
  });
});

describe("plus de blocage pour « Axion-IA » sans « .com »", () => {
  const BASE = {
    hubSlug: "compta",
    libelleInterne: "Compta",
    libellePublic: "Comptabilité",
    titreHub: "Les collaborateurs d’Axion-IA",
    phraseHub: "",
    faq: [],
    jetonCouleur: "sage",
    forme: "carre",
    ordre: 1,
    actif: true,
  };
  it("la console enregistre le texte normalisé", () => {
    const r = champsTypeSchema.safeParse(BASE);
    expect(r.success).toBe(true);
    expect(r.success && r.data.titreHub).toBe("Les collaborateurs d’Axion-IA.com");
  });
  it("jamais de refus causé par la correction : texte à la limite", () => {
    const base = "Les collaborateurs d’Axion-IA";
    const titreHub = base + "x".repeat(160 - base.length);
    const r = champsTypeSchema.safeParse({ ...BASE, titreHub });
    expect(r.success).toBe(true);
  });
  it("un jobTitle de 120 caractères finissant par Axion-IA reste accepté, sans rallonge", () => {
    const fin = " Axion-IA";
    const jobTitle = "x".repeat(120 - fin.length) + fin;
    expect(jobTitle).toHaveLength(120);
    const r = champsFicheSchema.safeParse({
      category: "conseiller",
      firstName: "Marie",
      jobTitle,
    });
    const echecJobTitle = !r.success && r.error.issues.some((i) => i.path[0] === "jobTitle");
    expect(echecJobTitle).toBe(false);
    if (r.success) expect(r.data.jobTitle.length).toBeLessThanOrEqual(120);
  });
  it("console : jobTitle d'une fiche apporteur refusé sur « réseau », pas sur « commerciale »", () => {
    const fiche = (category: string, jobTitle: string) =>
      champsFicheSchema.safeParse({ category, firstName: "Marie", jobTitle });
    const echoue = (r: ReturnType<typeof fiche>) =>
      !r.success && r.error.issues.some((i) => i.path[0] === "jobTitle");
    expect(echoue(fiche("apporteur", "Du réseau Axion-IA.com"))).toBe(true);
    expect(echoue(fiche("apporteur", "Ancienne commerciale, je couvre Lyon"))).toBe(false);
    // Une autre catégorie : le mot d'une autre liste ne bloque pas.
    expect(echoue(fiche("conseiller", "Ancienne commerciale, je couvre Lyon"))).toBe(false);
    expect(echoue(fiche("conseiller", "Ancienne commerciale"))).toBe(false);
  });
  it("le contrôle ne bloque plus", () => {
    expect(motsInterdits("Avec Axion-IA, je travaille.", "public")).toEqual([]);
  });
  it("« membre » et « depuis 2023 » bloquent toujours", () => {
    expect(contientInterditV3("Je suis membre d'Axion-IA")).toBe(true);
    expect(motsInterdits("Je travaille ici depuis 2023.", "public")).toContain("« depuis 2023 »");
    expect(motsInterdits("Un conseiller indépendant.", "public")).not.toEqual([]);
  });
});

describe("fonction (jobTitle) normalisée à la source", () => {
  const CONSENT = new Date("2026-11-01T10:00:00Z");
  const membre: MembrePublic = {
    slug: "camille",
    category: "specialiste_ia",
    firstName: "Camille",
    organizationName: null,
    jobTitle: "Conseillère Axion-IA",
    headline: "Camille forme les équipes des TPE et PME à l'IA, sur leurs propres dossiers.",
    bioMd: null,
    skills: [],
    languages: [],
    categoryAnswers: null,
    questionnaireVersion: null,
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: null,
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon",
    latitude: 45.76,
    longitude: 4.84,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: CONSENT,
    updatedAt: CONSENT,
  };
  it("sousTitre, titre et méta portent « Axion-IA.com »", () => {
    const { contenu } = ficheDepuisMembre(membre);
    expect(contenu.sousTitre).toBe("Conseillère Axion-IA.com");
    expect(contenu.titreSeo).not.toMatch(/Axion-IA(?!\.com)/);
    expect(contenu.metaDescription).not.toMatch(/Axion-IA(?!\.com)/);
  });
  it("titre et méta restent bornés au caractère près", () => {
    for (let n = 10; n < 140; n++) {
      const fonction = "F".repeat(n) + " Axion-IA";
      const e = { slug: "camille", nom: "Camille", fonction, ville: "Lyon", departement: "69" };
      expect(titreSeoV3(e).length).toBeLessThanOrEqual(TITRE_V3_MAX);
      expect(metaSeoV3(e).length).toBeLessThanOrEqual(META_V3_MAX);
    }
  });
});
