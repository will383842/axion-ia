/**
 * Les scripts d'enrichissement des fiches ne peuvent pas importer le TypeScript (conteneur de
 * production) : `scripts/regles-fiche-images.cjs` recopie les interdits. Ce test échoue si les deux
 * listes divergent, si une consigne cite à nouveau un tarif disparu, ou si le workflow permet de
 * réécrire en masse les fiches.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { controlerDoublon as controlerDoublonTs } from "@/server/image-bank/reecriture/unicite";
import {
  estFicheGrenoble,
  FORBIDDEN_CLAIMS,
  FORBIDDEN_CLAIMS_HORS_GRENOBLE,
} from "@/server/image-bank/utils/forbidden-claims";
import { FORBIDDEN_PRODUCTION_MENTION } from "@/server/image-bank/utils/production-mention";

const RACINE = process.cwd();
const lire = (chemin: string) => readFileSync(join(RACINE, chemin), "utf8");

const regles = createRequire(join(RACINE, "package.json"))("./scripts/regles-fiche-images.cjs") as {
  CONSIGNE: string;
  FORBIDDEN_CLAIMS: RegExp;
  FORBIDDEN_CLAIMS_HORS_GRENOBLE: RegExp;
  FORBIDDEN_PRODUCTION_MENTION: RegExp;
  estFicheGrenoble: (contexte?: { slug?: string | null; ville?: string | null }) => boolean;
  controlerDoublon: (
    fiche: Record<string, unknown>,
    autres: Array<Record<string, unknown>>,
  ) => string | null;
  controlerFiche: (
    fiche: Record<string, unknown>,
    contexte: { slug?: string | null; ville?: string | null },
  ) => string | null;
};

describe("copie CJS des interdits", () => {
  it.each([
    ["FORBIDDEN_CLAIMS", FORBIDDEN_CLAIMS, regles.FORBIDDEN_CLAIMS],
    [
      "FORBIDDEN_CLAIMS_HORS_GRENOBLE",
      FORBIDDEN_CLAIMS_HORS_GRENOBLE,
      regles.FORBIDDEN_CLAIMS_HORS_GRENOBLE,
    ],
    [
      "FORBIDDEN_PRODUCTION_MENTION",
      FORBIDDEN_PRODUCTION_MENTION,
      regles.FORBIDDEN_PRODUCTION_MENTION,
    ],
  ])("%s est identique au TypeScript", (_nom, ts, cjs) => {
    expect(cjs.source).toBe(ts.source);
    expect(cjs.flags).toBe(ts.flags);
  });

  it.each([
    { slug: "bureau-grenoble" },
    { slug: "bureau-pres-de-grenoble" },
    { ville: "Grenoble" },
    { ville: "Lyon", slug: "tableau" },
  ])("reconnaît la fiche Grenoble comme le TypeScript : %o", (contexte) => {
    expect(regles.estFicheGrenoble(contexte)).toBe(estFicheGrenoble(contexte));
  });
});

describe("contrôle d'une fiche avant écriture", () => {
  const propre = {
    alt: "Dirigeante d'une petite entreprise devant un écran de suivi",
    caption: "Une dirigeante suit son activité sur un écran.",
    description: "Vous voyez d'un coup d'oeil où part le temps de votre équipe.",
    metaTitle: "Suivre son activité simplement | Axion-IA",
    metaDescription: "Une dirigeante suit son activité sur un écran clair. Parlons-en.",
    keywordsSecondary: ["pilotage", "équipe"],
  };
  const contexte = { slug: "suivi-activite", ville: null };

  it("accepte une fiche sans promesse ni jargon", () => {
    expect(regles.controlerFiche(propre, contexte)).toBeNull();
  });

  it.each([
    "Audit à 490 € pour votre entreprise",
    "Offre dès 490 par mois",
    "Votre cabinet de conseil",
    "ROI garanti",
    "Gagnez du temps avec l'automatisation",
    "Connecté à votre CRM",
    "Un contrat relu en 2 minutes",
    "40 % de temps en plus",
    "Visuel généré par IA",
    "Atelier à Grenoble",
  ])("refuse « %s »", (texte) => {
    expect(regles.controlerFiche({ ...propre, description: texte }, contexte)).toMatch(
      /^description/,
    );
  });

  it("contrôle aussi les mots-clés et refuse un champ obligatoire vide", () => {
    expect(regles.controlerFiche({ ...propre, keywordsSecondary: ["workflow"] }, contexte)).toMatch(
      /^keywordsSecondary/,
    );
    expect(regles.controlerFiche({ ...propre, metaTitle: "" }, contexte)).toBe(
      "champ vide : metaTitle",
    );
  });
});

describe("anti-doublon : copie CJS identique au TypeScript", () => {
  const autres = [
    {
      slug: "a",
      title: "Toulouse : l'IA pour votre PME",
      metaDescription: "Une image de la ville rose pour parler d'IA.",
      faq: [{ question: "Où se tient la Journée IA ?" }],
    },
  ];
  it.each([
    [{ slug: "x", title: "toulouse, l’IA pour votre pme !" }, /^titre identique/],
    [
      { slug: "x", metaDescription: "Une image de la ville rose pour parler d'IA" },
      /^description courte/,
    ],
    [{ slug: "x", faq: [{ question: "où se tient la journée IA" }] }, /^question de FAQ/],
    [{ slug: "x", title: "Autre titre", metaDescription: "Autre", faq: [] }, null],
    [{ slug: "a", title: "Toulouse : l'IA pour votre PME" }, null],
  ])("%o", (fiche, attendu) => {
    const cjs = regles.controlerDoublon(fiche, autres);
    expect(cjs).toBe(controlerDoublonTs(fiche, autres));
    if (attendu) expect(cjs).toMatch(attendu);
    else expect(cjs).toBeNull();
  });

  it("les générateurs appellent le contrôle de doublon avant d'écrire", () => {
    expect(lire("scripts/enrich-images.cjs")).toContain("controlerDoublon(");
    expect(lire("scripts/enrich-images.cjs")).toContain("refusDoublon(img, enriched)");
    // Pas de filtre SQL d'égalité : il ne verrait que la casse, jamais la ponctuation.
    expect(lire("scripts/enrich-images.cjs")).not.toMatch(/mode: "insensitive"/);
    expect(lire("src/server/image-bank/services/image-seo-enrichment.service.ts")).not.toMatch(
      /mode: "insensitive"/,
    );
    expect(lire("src/server/image-bank/services/image-seo-enrichment.service.ts")).toContain(
      "controlerDoublon(",
    );
  });
});

describe("consignes et workflow", () => {
  it("la consigne des scripts ne cite ni tarif disparu ni « cabinet »", () => {
    expect(regles.CONSIGNE).not.toMatch(/490|cabinet|€/i);
    expect(regles.CONSIGNE).toContain("Axion IA SAS");
  });

  it.each([
    "scripts/enrich-images.cjs",
    "scripts/enrich-seeded-images.mts",
    "src/server/image-bank/services/image-seo-enrichment.service.ts",
    "src/server/image-bank/services/image-translation.service.ts",
    "src/server/image-bank/utils/villes-sitemap.ts",
  ])("%s ne contient ni tarif disparu ni « cabinet »", (chemin) => {
    expect(lire(chemin)).not.toMatch(/490|cabinet/i);
  });

  it("les scripts passent par le contrôle et n'ont plus de réécriture forcée", () => {
    for (const chemin of ["scripts/enrich-images.cjs", "scripts/enrich-seeded-images.mts"]) {
      const source = lire(chemin);
      expect(source).toContain("controlerFiche(");
      expect(source).not.toContain("--force");
    }
  });

  it("le workflow n'offre aucune réécriture en masse et copie les règles", () => {
    const workflow = lire(".github/workflows/image-bank-seed.yml");
    expect(workflow).not.toMatch(/force/i);
    expect(workflow).toContain("scripts/regles-fiche-images.cjs");
  });
});
