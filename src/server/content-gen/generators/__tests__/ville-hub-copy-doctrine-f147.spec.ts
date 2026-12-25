/**
 * F147 — ville-hub-copy : contrôle de doctrine (rejet comme dans le worker) et section
 * « chiffres vérifiés » dans la consigne. Et fiches du guide indépendantes de
 * `QUALITY_PROFILES_ENABLED` dans `buildPh3PromptAugmentation`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../kb/chiffres-verifies", async (orig) => ({
  ...(await orig<typeof import("../../kb/chiffres-verifies")>()),
  sectionChiffresVerifies: () => "\n## CHIFFRES VÉRIFIÉS (test)\n- 12 % : exemple (Insee)\n",
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { bannedPhrase: { findMany: vi.fn(async () => []) } },
}));

import {
  buildUserPrompt,
  controleDoctrineCopyHub,
  type VilleHubCopyOutput,
} from "../ville-hub-copy";
import { buildPh3PromptAugmentation } from "../../prompt-augmentation";
import { sectionChiffresVerifies } from "../../kb/chiffres-verifies";
import { getPublic } from "../../kb/publics";

const PROPRE: VilleHubCopyOutput = {
  pitchFr: "Axion-IA accompagne les équipes de Lyon dans leurs premiers usages de l'IA.",
  directAnswerFr:
    "Axion-IA aide les dirigeants lyonnais à choisir des tâches simples à confier à l'IA.",
  ecosystemFr: "Le tissu économique lyonnais compte de nombreux services aux entreprises.",
  distancesFr: "Lyon Part-Dieu se trouve à deux heures de Paris en train.",
  topSectorsNaf: ["Services", "Commerce"],
  servicesContext: {
    audit: { fr: "Cartographier les tâches répétitives d'un service à Lyon." },
    interventions: { fr: "Former une équipe sur ses propres dossiers à Lyon." },
    implementation: { fr: "Mettre en place un assistant validé par une personne." },
    unAUn: { fr: "Un échange individuel avec le dirigeant, à distance." },
  },
  faqGeolocalisee: [
    { q: "Comment démarrer à Lyon ?", a: "Par un premier échange gratuit et sans engagement." },
  ],
} as unknown as VilleHubCopyOutput;

describe("ville-hub-copy × doctrine", () => {
  it("un texte propre passe", async () => {
    expect((await controleDoctrineCopyHub(PROPRE)).passed).toBe(true);
  });

  it("un texte avec une formule refusée par la doctrine est rejeté, avec retour pour la passe suivante", async () => {
    const mauvais = {
      ...PROPRE,
      pitchFr: "Axion-IA vous offre un résultat garanti à Lyon.",
    } as VilleHubCopyOutput;
    const r = await controleDoctrineCopyHub(mauvais);
    expect(r.passed).toBe(false);
    expect(r.retryFeedback).toMatch(/doctrine/i);
    expect(r.retryFeedback).toMatch(/garantie/);
  });

  it("une violation dans la FAQ est aussi rejetée", async () => {
    const mauvais = {
      ...PROPRE,
      faqGeolocalisee: [{ q: "Financement ?", a: "Finançable à 100 % par votre OPCO." }],
    } as VilleHubCopyOutput;
    expect((await controleDoctrineCopyHub(mauvais)).passed).toBe(false);
  });
});

describe("ville-hub-copy × chiffres vérifiés", () => {
  const sauveGuide = process.env.CONTENU_GUIDE_CONVICTION_V1;
  afterEach(() => {
    if (sauveGuide === undefined) delete process.env.CONTENU_GUIDE_CONVICTION_V1;
    else process.env.CONTENU_GUIDE_CONVICTION_V1 = sauveGuide;
  });

  it("la consigne porte la section des chiffres vérifiés", () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    const ville = {
      slug: "lyon",
      nameFr: "Lyon",
      region: "Auvergne-Rhône-Alpes",
      departement: "69",
      inseeCode: "69123",
      population: 520000,
      geo: { lat: 45.7, lon: 4.8 },
    } as unknown as Parameters<typeof buildUserPrompt>[0];
    const prompt = buildUserPrompt(ville, "KB", "", "");
    const section = sectionChiffresVerifies();
    expect(section.trim().length).toBeGreaterThan(0);
    expect(prompt).toContain(section);
    expect(prompt).toContain("## Tarifs Axion-IA");
  });
});

describe("buildPh3PromptAugmentation : fiches du guide sans QUALITY_PROFILES_ENABLED", () => {
  const sauveQ = process.env.QUALITY_PROFILES_ENABLED;
  const sauveG = process.env.CONTENU_GUIDE_CONVICTION_V1;
  afterEach(() => {
    if (sauveQ === undefined) delete process.env.QUALITY_PROFILES_ENABLED;
    else process.env.QUALITY_PROFILES_ENABLED = sauveQ;
    if (sauveG === undefined) delete process.env.CONTENU_GUIDE_CONVICTION_V1;
    else process.env.CONTENU_GUIDE_CONVICTION_V1 = sauveG;
  });
  const input = {
    contentType: "blog_from_title",
    targetSearchIntent: "informational",
    targetSecteur: "comptabilite_finance",
    targetPublic: "dirigeant-pme",
  } as unknown as Parameters<typeof buildPh3PromptAugmentation>[0];

  it("guide allumé, QUALITY éteint : fiches présentes", () => {
    delete process.env.QUALITY_PROFILES_ENABLED;
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    const out = buildPh3PromptAugmentation(input);
    expect(out).toContain(`=== PUBLIC VISÉ : ${getPublic("dirigeant-pme")!.libelle} ===`);
    expect(out).toContain("=== SECTEUR VISÉ");
  });

  it("guide éteint, QUALITY éteint : chaîne vide, comme avant", () => {
    delete process.env.QUALITY_PROFILES_ENABLED;
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "false";
    expect(buildPh3PromptAugmentation(input)).toBe("");
  });

  it("guide allumé, QUALITY allumé : fiches présentes ; inclureGuide:false les retire", () => {
    process.env.QUALITY_PROFILES_ENABLED = "true";
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    expect(buildPh3PromptAugmentation(input)).toContain("=== SECTEUR VISÉ");
    expect(buildPh3PromptAugmentation(input, { inclureGuide: false })).not.toContain(
      "=== SECTEUR VISÉ",
    );
  });
});
