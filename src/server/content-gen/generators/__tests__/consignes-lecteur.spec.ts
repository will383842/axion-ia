/**
 * AUD-L16 et L16b : les consignes des anciens générateurs d'articles et de la phase 8 servent
 * d'abord le lecteur.
 * On lit les prompts RÉELLEMENT envoyés (fournisseur et base de connaissances simulés).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));
vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));

import { blogFromKeywordsGenerator } from "../blog-from-keywords";
import { blogFromTitleGenerator } from "../blog-from-title";
import { comparisonGenerator } from "../comparison";
import { guidePilierGenerator } from "../guide-pilier";
import { CONFIGS_PHASE8_POUR_TEST, V7_PHASE8_CONTENT_TYPE_SLUGS } from "../v7-phase8-generators";
import { runV7Phase8Pipeline } from "../v7-phase8-shared";
import {
  CONSIGNE_IA_PAS_TOUJOURS,
  CONSIGNE_LECTEUR_DABORD,
  CONSIGNE_LIMITES_ET_CONTROLE,
} from "../consignes-lecteur";
import type { GeneratorBaseInput } from "../types";

const COMMUNES = [CONSIGNE_LECTEUR_DABORD, CONSIGNE_IA_PAS_TOUJOURS, CONSIGNE_LIMITES_ET_CONTROLE];

const ANCIENNES = [
  /100 ?% centré/i,
  /Axion-IA-centric/i,
  /TOUJOURS ce qu'Axion-IA/i,
  /position 1\b(?!\/)/i,
  /en numéro 1/i,
];

const PLAN = {
  title: "Automatisation comptable : gagnez du temps chaque mois",
  metaTitle: "Automatisation comptable : gagner du temps",
  metaDescription:
    "Automatisation comptable pour PME : étapes, outils et pièges à éviter pour gagner du temps chaque mois, sans perdre le contrôle de vos écritures ni de vos justificatifs.",
  slug: "automatisation-comptable",
  directAnswer: Array.from({ length: 45 }, () => "mot").join(" "),
  faq: Array.from({ length: 6 }, (_, i) => ({ q: `Question ${i + 1} ?`, a: "Réponse." })),
  tags: [],
  keyTakeaway: "k",
  expertTake: "e",
  outline: [{ h2: "Par où commencer ?", brief: "b1" }],
  sections: Array.from({ length: 8 }, (_, i) => ({ position: i + 1, title: `S${i}`, brief: "b" })),
  bodyHtml: "<h2>Par où commencer ?</h2><p>Texte.</p>",
};

beforeEach(() => {
  routerGenerate.mockReset();
  routerGenerate.mockImplementation(async () => ({
    output: JSON.stringify(PLAN),
    costUsd: 0,
    tokensInput: 1,
    tokensOutput: 1,
  }));
});

describe("consignes communes", () => {
  it("disent : lecteur d'abord, une seule section Axion-IA.com vers la fin", () => {
    expect(CONSIGNE_LECTEUR_DABORD).toContain("d'abord le lecteur");
    expect(CONSIGNE_LECTEUR_DABORD).toMatch(/UNE SEULE section, vers la fin.*Axion-IA\.com/);
    expect(CONSIGNE_IA_PAS_TOUJOURS).toMatch(/pas la bonne solution.*s'abstenir/);
    expect(CONSIGNE_LIMITES_ET_CONTROLE).toMatch(/limites.*par une personne/);
  });
});

describe.each([
  ["blog_from_keywords", blogFromKeywordsGenerator],
  ["blog_from_title", blogFromTitleGenerator],
  ["comparison", comparisonGenerator],
  ["guide_pilier", guidePilierGenerator],
] as const)("%s", (contentType, generateur) => {
  it("chaque consigne envoyée porte les trois phrases et plus les anciennes formules", async () => {
    // Le résultat de la génération importe peu ici (les contrôles de qualité peuvent refuser
    // le texte simulé) : seuls les prompts envoyés sont vérifiés.
    await generateur
      .generate({
        jobId: "job-test",
        contentType,
        targetSearchIntent: "informational",
        targetAudienceSize: "PME",
        primaryKeyword: "automatisation comptable",
      } as unknown as GeneratorBaseInput)
      .catch(() => undefined);
    const requetes = routerGenerate.mock.calls.map(
      ([r]) => r as { systemPrompt: string; userPrompt: string },
    );
    // Au moins le plan et la rédaction.
    expect(requetes.length).toBeGreaterThanOrEqual(2);
    for (const r of requetes) {
      for (const phrase of COMMUNES) expect(r.systemPrompt.split(phrase)).toHaveLength(2);
      for (const ancienne of ANCIENNES) {
        expect(`${r.systemPrompt}\n${r.userPrompt}`).not.toMatch(ancienne);
      }
    }
  });
});

describe("phase 8 (AUD-L16b)", () => {
  it("couvre les 12 générateurs", () => {
    expect(V7_PHASE8_CONTENT_TYPE_SLUGS).toHaveLength(12);
  });

  it.each(V7_PHASE8_CONTENT_TYPE_SLUGS)(
    "%s : la consigne envoyée porte les trois phrases et plus les anciennes formules",
    async (contentType) => {
      await runV7Phase8Pipeline(
        {
          jobId: "job-test",
          contentType,
          targetSearchIntent: "informational",
          targetAudienceSize: "PME",
          primaryKeyword: "automatisation comptable",
        } as unknown as GeneratorBaseInput,
        CONFIGS_PHASE8_POUR_TEST[contentType]!,
      ).catch(() => undefined);
      const requetes = routerGenerate.mock.calls.map(
        ([r]) => r as { systemPrompt: string; userPrompt: string },
      );
      expect(requetes.length).toBeGreaterThanOrEqual(1);
      for (const r of requetes) {
        for (const phrase of COMMUNES) expect(r.systemPrompt.split(phrase)).toHaveLength(2);
        const envoye = `${r.systemPrompt}\n${r.userPrompt}`;
        expect(envoye).not.toMatch(/centric/i);
        expect(envoye).not.toMatch(/position 1\b(?!\/)/i);
      }
    },
  );
});
