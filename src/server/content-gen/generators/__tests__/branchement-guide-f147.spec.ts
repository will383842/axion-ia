/**
 * F147 — mêmes consignes pour tous les générateurs.
 * Interrupteur allumé (`CONTENU_GUIDE_CONVICTION_V1=true`) : la consigne porte la fiche public /
 * secteur, la consigne « contenu utile » et le glossaire, comme `blog_from_title`.
 * Éteint : sortie identique, que les entrées de ciblage soient présentes ou non.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));
vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));
vi.mock("@/lib/prisma", () => ({
  prisma: { bannedPhrase: { findMany: vi.fn(async () => []) } },
}));
vi.mock("@/server/observatoire/snapshot", () => ({
  readLatestSnapshot: vi.fn(async () => ({
    totalResponses: 120,
    insights: {},
    distributions: {},
  })),
  countRealResponses: vi.fn(async () => 120),
}));

import { blogFromKeywordsGenerator } from "../blog-from-keywords";
import { blogFromRssGenerator } from "../blog-from-rss";
import { blogArticleGenerator } from "../blog-article";
import { comparisonGenerator } from "../comparison";
import { faqStandaloneGenerator } from "../faq-standalone";
import { qaDerivedGenerator } from "../qa-derived";
import { guidePilierGenerator } from "../guide-pilier";
import { barometerInsightGenerator } from "../barometer-insight";
import {
  vsComparatorGenerator,
  alternativeToGenerator,
  topXInYGenerator,
  howToXInYGenerator,
  bestForXInYGenerator,
  calculatorRoiGenerator,
  glossaryTermGenerator,
  whatIsXGenerator,
  faqGeoGenerator,
  caseStudyLocalGenerator,
  longTailKeywordGenerator,
  painPointSolutionGenerator,
} from "../v7-phase8-generators";
import { getPublic } from "../../kb/publics";
import { MARQUEUR_CONTENU_UTILE } from "../../brand/consigne-contenu-utile";
import { BLOC_POSITIONNEMENT } from "../../brand/positionnement";
import {
  blocContenuUtileGuide,
  blocFichesGuide,
  blocGlossaireGuide,
  blocNeutraliteActualite,
} from "../branchement-guide";
import { guideConvictionActif } from "../../brand/guide-conviction";
import type { Generator, GeneratorBaseInput } from "../types";

const MOTS = "RAG LLM";
const fabrique = (contentType: string, extra: object = {}) =>
  ({
    jobId: "job-f147",
    contentType,
    targetSearchIntent: "informational",
    targetAudienceSize: "PME",
    primaryKeyword: MOTS,
    ...extra,
  }) as unknown as GeneratorBaseInput;

const CIBLAGE = { targetSecteur: "comptabilite_finance", targetPublic: "dirigeant-pme" };

/** Tous les prompts (système + utilisateur) envoyés au routeur pendant une génération. */
async function prompts(gen: Generator, input: GeneratorBaseInput): Promise<string> {
  routerGenerate.mockReset();
  routerGenerate.mockResolvedValue({ output: "{}", costUsd: 0, tokensInput: 1, tokensOutput: 1 });
  await gen.generate(input).catch(() => undefined);
  return routerGenerate.mock.calls
    .map(([req]) => `${String(req.systemPrompt)}\n<<USER>>\n${String(req.userPrompt)}`)
    .join("\n<<APPEL>>\n");
}

const sauve = process.env.CONTENU_GUIDE_CONVICTION_V1;
beforeEach(() => delete process.env.CONTENU_GUIDE_CONVICTION_V1);
afterEach(() => {
  if (sauve === undefined) delete process.env.CONTENU_GUIDE_CONVICTION_V1;
  else process.env.CONTENU_GUIDE_CONVICTION_V1 = sauve;
});

const libellePublic = getPublic("dirigeant-pme")!.libelle;
const FICHES = [`=== PUBLIC VISÉ : ${libellePublic} ===`, "=== SECTEUR VISÉ"];
const GLOSSAIRE = "Vocabulaire de référence";

interface Cas {
  readonly nom: string;
  readonly gen: Generator;
  readonly type: string;
  readonly extra?: object;
  /** Le guide ajoute la consigne « contenu utile » (absente de l'existant). */
  readonly contenuUtile: boolean;
  /** Le guide ajoute le glossaire (absent de l'existant). */
  readonly glossaire: boolean;
}

const CAS: ReadonlyArray<Cas> = [
  {
    nom: "blog_from_keywords",
    gen: blogFromKeywordsGenerator,
    type: "blog_from_keywords",
    contenuUtile: false,
    glossaire: false,
  },
  {
    nom: "blog_from_rss",
    gen: blogFromRssGenerator,
    type: "blog_from_rss",
    extra: { rssItemTitle: "Une actualité" },
    contenuUtile: true,
    glossaire: false,
  },
  {
    nom: "comparison",
    gen: comparisonGenerator,
    type: "comparison",
    contenuUtile: true,
    glossaire: false,
  },
  {
    nom: "faq_standalone",
    gen: faqStandaloneGenerator,
    type: "faq_standalone",
    contenuUtile: false,
    glossaire: false,
  },
  {
    nom: "qa_derived",
    gen: qaDerivedGenerator,
    type: "qa_derived",
    contenuUtile: false,
    glossaire: false,
  },
  {
    nom: "guide_pilier",
    gen: guidePilierGenerator,
    type: "guide_pilier",
    contenuUtile: false,
    glossaire: false,
  },
  {
    nom: "barometer_insight",
    gen: barometerInsightGenerator,
    type: "barometer_insight",
    contenuUtile: true,
    glossaire: true,
  },
  {
    nom: "vs_comparator",
    gen: vsComparatorGenerator,
    type: "vs_comparator",
    contenuUtile: true,
    glossaire: true,
  },
  {
    nom: "alternative_to",
    gen: alternativeToGenerator,
    type: "alternative_to",
    contenuUtile: true,
    glossaire: true,
  },
  {
    nom: "top_x_in_y",
    gen: topXInYGenerator,
    type: "top_x_in_y",
    contenuUtile: true,
    glossaire: true,
  },
  {
    nom: "best_for_x_in_y",
    gen: bestForXInYGenerator,
    type: "best_for_x_in_y",
    contenuUtile: true,
    glossaire: true,
  },
  {
    nom: "calculator_roi",
    gen: calculatorRoiGenerator,
    type: "calculator_roi",
    contenuUtile: true,
    glossaire: true,
  },
  {
    nom: "glossary_term",
    gen: glossaryTermGenerator,
    type: "glossary_term",
    contenuUtile: true,
    glossaire: true,
  },
  {
    nom: "case_study_local",
    gen: caseStudyLocalGenerator,
    type: "case_study_local",
    contenuUtile: true,
    glossaire: true,
  },
  {
    nom: "long_tail_keyword",
    gen: longTailKeywordGenerator,
    type: "long_tail_keyword",
    contenuUtile: false,
    glossaire: true,
  },
  {
    nom: "pain_point_solution",
    gen: painPointSolutionGenerator,
    type: "pain_point_solution",
    contenuUtile: false,
    glossaire: true,
  },
  {
    nom: "how_to_x_in_y",
    gen: howToXInYGenerator,
    type: "how_to_x_in_y",
    contenuUtile: false,
    glossaire: true,
  },
  {
    nom: "what_is_x",
    gen: whatIsXGenerator,
    type: "what_is_x",
    contenuUtile: false,
    glossaire: true,
  },
  { nom: "faq_geo", gen: faqGeoGenerator, type: "faq_geo", contenuUtile: false, glossaire: true },
];

describe.each(CAS)("$nom", ({ gen, type, extra, contenuUtile, glossaire }) => {
  const base = () => fabrique(type, extra);
  const cible = () => fabrique(type, { ...extra, ...CIBLAGE });

  it("éteint : sortie identique, avec ou sans ciblage, aucune consigne ajoutée", async () => {
    const sans = await prompts(gen, base());
    const avec = await prompts(gen, cible());
    expect(sans.length).toBeGreaterThan(0);
    expect(avec).toBe(sans);
    for (const f of FICHES) expect(avec).not.toContain(f);
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "false";
    expect(await prompts(gen, cible())).toBe(sans);
  });

  it("allumé : fiche public + fiche secteur dans la consigne", async () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    const avec = await prompts(gen, cible());
    for (const f of FICHES) expect(avec).toContain(f);
    // La fiche est dans le message utilisateur, jamais dans le message système.
    const [systeme] = avec.split("<<USER>>");
    for (const f of FICHES) expect(systeme).not.toContain(f);
  });

  if (contenuUtile) {
    it("allumé : consigne « contenu utile » ajoutée (absente éteint)", async () => {
      const eteint = await prompts(gen, base());
      process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
      const allume = await prompts(gen, base());
      expect(allume).toContain(MARQUEUR_CONTENU_UTILE);
      expect(eteint).not.toContain(MARQUEUR_CONTENU_UTILE);
    });
  }

  if (glossaire) {
    it("allumé : glossaire ajouté (absent éteint)", async () => {
      const eteint = await prompts(gen, base());
      process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
      const allume = await prompts(gen, base());
      expect(allume).toContain(GLOSSAIRE);
      expect(eteint).not.toContain(GLOSSAIRE);
    });
  }
});

describe("blog_from_rss : actualité neutre", () => {
  it("allumé : aucune consigne de positionnement commercial, aucune incitation à vendre", async () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    const p = await prompts(
      blogFromRssGenerator,
      fabrique("blog_from_rss", { ...CIBLAGE, rssItemTitle: "Une actualité" }),
    );
    expect(p).not.toContain(BLOC_POSITIONNEMENT);
    expect(p).not.toContain("TABLEAU OBLIGATOIRE");
    expect(p).toContain("sans inciter à acheter ni à réserver");
    expect(p).toContain(MARQUEUR_CONTENU_UTILE);
  });
});

const compte = (texte: string, motif: string) => texte.split(motif).length - 1;

describe("blog_article : mêmes consignes que les autres générateurs", () => {
  it("allumé : reçoit les fiches public et secteur (voulu)", async () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    const p = await prompts(blogArticleGenerator, fabrique("blog_article", CIBLAGE));
    for (const f of FICHES) expect(p).toContain(f);
  });

  it("éteint : aucune fiche", async () => {
    const p = await prompts(blogArticleGenerator, fabrique("blog_article", CIBLAGE));
    expect(p.length).toBeGreaterThan(0);
    for (const f of FICHES) expect(p).not.toContain(f);
  });
});

describe('interrupteur éteint : les blocs rendent ""', () => {
  const entree = {
    contentType: "blog_from_title",
    targetSearchIntent: "informational",
    ...CIBLAGE,
  };

  it("blocs vides quand guideConvictionActif() est faux", () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "false";
    expect(guideConvictionActif()).toBe(false);
    expect(blocFichesGuide(entree as never)).toBe("");
    expect(blocContenuUtileGuide("article" as never)).toBe("");
    expect(blocGlossaireGuide([MOTS])).toBe("");
    expect(blocNeutraliteActualite()).toBe("");
  });

  it("garde-fou : les mêmes blocs ne sont pas vides allumé", () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    expect(blocFichesGuide(entree as never)).toContain("=== PUBLIC VISÉ");
    expect(blocNeutraliteActualite()).not.toBe("");
    expect(blocGlossaireGuide([MOTS])).toContain(GLOSSAIRE);
  });

  it.each([
    ["vs_comparator", vsComparatorGenerator, undefined],
    ["glossary_term", glossaryTermGenerator, undefined],
    ["blog_from_rss", blogFromRssGenerator, { rssItemTitle: "Une actualité" }],
  ] as const)("%s éteint : aucun marqueur ajouté par la PR", async (type, gen, extra) => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "false";
    const p = await prompts(gen as Generator, fabrique(type, { ...extra, ...CIBLAGE }));
    expect(p.length).toBeGreaterThan(0);
    expect(p).not.toContain("=== PUBLIC VISÉ");
    expect(p).not.toContain("=== SECTEUR VISÉ");
    expect(p).not.toContain(MARQUEUR_CONTENU_UTILE);
    if (type !== "blog_from_rss") expect(p).not.toContain(GLOSSAIRE); // rss l'avait déjà avant la PR
    expect(p).not.toContain("sans inciter à acheter ni à réserver");
  });
});

describe("pas de doublon avec QUALITY_PROFILES_ENABLED et le guide allumés", () => {
  const sauveQ = process.env.QUALITY_PROFILES_ENABLED;
  afterEach(() => {
    if (sauveQ === undefined) delete process.env.QUALITY_PROFILES_ENABLED;
    else process.env.QUALITY_PROFILES_ENABLED = sauveQ;
  });

  it.each([
    ["vs_comparator", vsComparatorGenerator],
    ["glossary_term", glossaryTermGenerator],
    ["blog_article", blogArticleGenerator],
  ] as const)("%s : « === PUBLIC VISÉ » une seule fois par appel", async (type, gen) => {
    process.env.QUALITY_PROFILES_ENABLED = "true";
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    const p = await prompts(gen as Generator, fabrique(type, CIBLAGE));
    const appels = p.split("\n<<APPEL>>\n");
    expect(compte(p, "=== PUBLIC VISÉ")).toBeGreaterThan(0);
    for (const a of appels) expect(compte(a, "=== PUBLIC VISÉ")).toBeLessThanOrEqual(1);
    expect(compte(appels[0]!, "=== PUBLIC VISÉ")).toBe(1);
  });
});
