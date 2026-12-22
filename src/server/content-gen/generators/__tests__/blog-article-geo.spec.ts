/**
 * GEO-G (issue #4477, fiches C55, C56, C57, C59, C61, C65) : le générateur principal
 * `blog_article` porte les consignes GEO dans les prompts RÉELLEMENT envoyés, et une FAQ hors
 * de 5 à 8 questions est corrigée au 2e essai du plan, sans jamais bloquer l'article.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));
vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));

import { blogArticleGenerator } from "../blog-article";
import {
  GEO_CHIFFRES,
  GEO_DEFINITIONS,
  GEO_DELAIS,
  GEO_FAQ,
  GEO_H2,
  GEO_PARAGRAPHES,
  GEO_PLAN,
  borneFaqGeo,
  defautsFaqGeo,
} from "../../brand/consigne-geo-article";
import type { GeneratorBaseInput } from "../types";

/** Anciennes consignes, contraires aux recommandations de l'audit. */
const MOTIFS_INTERDITS_GEO = [
  "100 % centré Axion-IA",
  "titre de section, 5-9 mots",
  "People-Also-Ask",
  "0 prix en dur, 0 délai chiffré",
  "2-3 paragraphes pleins",
  "ROI & preuves →",
  "L'angle est TOUJOURS ce qu'Axion-IA fait",
];

const faq = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ q: `Question ${i + 1} ?`, a: "Réponse." }));

const PLAN = {
  title: "Automatisation comptable : gagnez du temps chaque mois",
  metaTitle: "Automatisation comptable : gagner du temps",
  metaDescription:
    "Automatisation comptable pour PME : étapes, outils et pièges à éviter pour gagner du temps chaque mois, sans perdre le contrôle de vos écritures ni de vos justificatifs.",
  slug: "automatisation-comptable",
  directAnswer: Array.from({ length: 45 }, () => "mot").join(" "),
  faq: faq(6),
  tags: [],
  keyTakeaway: "k",
  expertTake: "e",
  outline: [{ h2: "Par où commencer ?", brief: "b1" }],
  bodyHtml: "<h2>Par où commencer ?</h2><p>Texte.</p>",
};
const INPUT = {
  jobId: "job-test",
  contentType: "blog_article",
  targetSearchIntent: "informational",
  targetAudienceSize: "PME",
  primaryKeyword: "automatisation comptable",
} as unknown as GeneratorBaseInput;

type Requete = { systemPrompt: string; userPrompt: string };

/** `faqs[i]` = FAQ rendue au i-ème appel ; la dernière vaut pour tous les suivants. */
const generer = (...faqs: ReturnType<typeof faq>[]) =>
  genererSorties(...faqs.map((f) => JSON.stringify({ ...PLAN, faq: f })));

/** Même chose avec les sorties brutes du modèle. */
async function genererSorties(...sorties: string[]) {
  let n = 0;
  routerGenerate.mockImplementation(async () => ({
    output: sorties[Math.min(n++, sorties.length - 1)],
    costUsd: 0,
    tokensInput: 1,
    tokensOutput: 1,
  }));
  const sortie = await blogArticleGenerator.generate(INPUT);
  const requetes = routerGenerate.mock.calls.map(([r]) => r as Requete);
  const estPlan = (r: Requete) => r.userPrompt.startsWith("Prépare le PLAN");
  return {
    sortie,
    plans: requetes.filter(estPlan),
    corps: requetes.filter((r) => !estPlan(r)),
  };
}

beforeEach(() => routerGenerate.mockReset());

describe("blog_article : consignes GEO envoyées", () => {
  it("plan : H2 en questions, FAQ de 5 à 8, ordre centré sur le lecteur, délais sourcés", async () => {
    const { plans } = await generer(faq(6));
    const { systemPrompt, userPrompt } = plans[0]!;
    for (const regle of [GEO_H2, GEO_FAQ, GEO_PLAN, GEO_DELAIS])
      expect(systemPrompt).toContain(regle);
    for (const p of [systemPrompt, userPrompt]) {
      expect(p).toContain("faq:[{q,a}×5 à 8]");
      expect(p).not.toContain("faq:[{q,a}×8]");
    }
  });

  it("corps : réponse sous chaque H2, définitions, chiffres datés, paragraphes courts", async () => {
    const { corps } = await generer(faq(6));
    const { systemPrompt } = corps[0]!;
    for (const regle of [GEO_DEFINITIONS, GEO_CHIFFRES, GEO_PARAGRAPHES, GEO_DELAIS])
      expect(systemPrompt).toContain(regle);
    expect(systemPrompt).toMatch(/Sous CHAQUE <h2>, commence par une réponse autonome de 40-60/);
  });

  it("plus aucune ancienne consigne contraire, au plan comme au corps", async () => {
    const { plans, corps } = await generer(faq(6));
    for (const { systemPrompt } of [plans[0]!, corps[0]!])
      for (const motif of MOTIFS_INTERDITS_GEO) expect(systemPrompt).not.toContain(motif);
  });
});

describe("blog_article : nombre de questions de la FAQ", () => {
  it("6 questions : un seul appel de plan", async () => {
    const { plans, sortie } = await generer(faq(6));
    expect(plans).toHaveLength(1);
    expect(sortie.faq).toHaveLength(6);
  });

  it("4 questions : le 2e essai reçoit la correction", async () => {
    const { plans, sortie } = await generer(faq(4), faq(6));
    expect(plans).toHaveLength(2);
    expect(plans[1]!.userPrompt).toContain("la FAQ compte 4 question(s) : il en faut de 5 à 8");
    expect(sortie.faq).toHaveLength(6);
  });

  it("toujours 4 questions : l'article sort quand même (forme, jamais bloquante)", async () => {
    const { plans, sortie } = await generer(faq(4));
    expect(plans).toHaveLength(2);
    expect(sortie.faq).toHaveLength(4);
  });

  it("toujours 10 questions : les 8 premières sont gardées", async () => {
    const { sortie } = await generer(faq(10));
    expect(sortie.faq).toHaveLength(8);
  });
});

describe("blog_article : un 2e essai raté ne perd pas le premier plan", () => {
  const plan4 = JSON.stringify({ ...PLAN, faq: faq(4) });
  const corpsOk = JSON.stringify(PLAN);

  it("2e essai illisible : le premier plan est repris", async () => {
    const { plans, sortie } = await genererSorties(plan4, "pas du JSON", corpsOk);
    expect(plans).toHaveLength(2);
    expect(sortie.title).toBe(PLAN.title);
    expect(sortie.faq).toHaveLength(4);
  });

  it("2e essai au titre hors sujet : le premier plan est repris", async () => {
    const horsSujet = JSON.stringify({ ...PLAN, title: "Autre chose" });
    const { sortie } = await genererSorties(plan4, horsSujet, corpsOk);
    expect(sortie.title).toBe(PLAN.title);
    expect(sortie.faq).toHaveLength(4);
  });

  it("FAQ rendue en objet : l'article sort, sans FAQ", async () => {
    const { sortie } = await genererSorties(JSON.stringify({ ...PLAN, faq: { q: "x", a: "y" } }));
    expect(sortie.faq).toEqual([]);
  });
});

describe("règles GEO", () => {
  it("ni FAQ en double dans le corps, ni montant demandé dans le plan", () => {
    expect(GEO_H2).toContain("jamais de section « Questions fréquentes »");
    expect(GEO_PLAN).toContain("aucun montant en euros");
  });

  it("bornes 5 et 8, FAQ absente comprise", () => {
    for (const n of [5, 8]) expect(defautsFaqGeo(faq(n))).toEqual([]);
    for (const n of [4, 9]) expect(defautsFaqGeo(faq(n))).toHaveLength(1);
    expect(defautsFaqGeo(undefined)).toHaveLength(1);
    expect(borneFaqGeo(undefined)).toEqual([]);
  });

  it("restent dans le Guide v2 : marque entière, aucun prix, aucun mot écarté", () => {
    const tout = [
      GEO_H2,
      GEO_FAQ,
      GEO_PLAN,
      GEO_DEFINITIONS,
      GEO_CHIFFRES,
      GEO_DELAIS,
      GEO_PARAGRAPHES,
    ].join("\n");
    expect(tout).not.toMatch(/Axion-IA(?!\.com)/);
    expect(tout).not.toMatch(/€|\bEUR\b|\bROI\b|\bETI\b|cas d'usage|patron|Grenoble|garanti/);
  });
});
