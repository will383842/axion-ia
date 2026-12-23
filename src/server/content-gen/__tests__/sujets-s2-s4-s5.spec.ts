/** SUJ-S2, S4, S5 : mot-clé selon le type d'article, pages ville, mots-clés temps et coût. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const queryRawMock = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock("@/lib/prisma", () => ({
  prisma: { $queryRaw: (...args: unknown[]) => queryRawMock(...args) },
}));
vi.mock("../lib/mot-cle-deja-vise", async (orig) => ({
  ...(await orig<typeof import("../lib/mot-cle-deja-vise")>()),
  chargerMotsClesDejaVises: async () => ({ requetes: new Set(), titres: [], complet: true }),
}));
vi.mock("../lib/garde-doublon-campagne", () => ({
  chargerCorpusCampagne: async () => [],
  doublonDeCampagne: () => null,
}));

import { ALL_KEYWORD_SEEDS } from "@/content/keywords/master";
import { KW_S2_COMPARATIFS_DEFINITIONS } from "@/content/keywords/s2-comparatifs-definitions";
import { KW_S5_PROBLEMES } from "@/content/keywords/s5-problemes-temps-cout";
import { lotsAllumes } from "@/content/keywords/seeds-a-amorcer";
import { validateAllSeeds } from "@/content/keywords/validate";

import { selectKeywordRich } from "../keyword-selector";
import { generateGeoKeywords } from "../keyword-templates";
import { evaluerSujetCible } from "../sujet-cible";

const VILLE = { name: "Rennes", regionName: "Bretagne" };
const VERTICALES = [
  "audits",
  "interventions_formations",
  "un_a_un",
  "implementations",
  "sites_web_augmentes",
  "transversal",
];
const sql = (): string => (queryRawMock.mock.calls[0]![0] as { sql: string }).sql;
const valeurs = (): unknown[] => (queryRawMock.mock.calls[0]![0] as { values: unknown[] }).values;

beforeEach(() => {
  queryRawMock.mockReset();
  queryRawMock.mockResolvedValue([
    { term: "audit IA pour TPE", search_intent: null, cluster_id: null },
  ]);
});
afterEach(() => vi.unstubAllEnvs());

describe("SUJ-S2 : le mot-clé suit le type d'article", () => {
  it("éteint : aucune préférence dans la requête", async () => {
    await selectKeywordRich({ vertical: "audits", contentType: "comparison" });
    expect(sql()).not.toContain("search_intent IN");
  });

  it("allumé : un comparatif prend d'abord les mots-clés comparatifs", async () => {
    vi.stubEnv("SUJETS_MOTCLE_PAR_TYPE_ENABLED", "true");
    await selectKeywordRich({ vertical: "audits", contentType: "vs_comparator" });
    expect(sql()).toContain("search_intent IN");
    expect(sql().indexOf("search_intent IN")).toBeLessThan(sql().indexOf("c.cluster_last"));
    expect(valeurs()).toEqual(expect.arrayContaining(["comparatif", "commercial_investigation"]));
  });

  it("allumé : une définition prend d'abord les « qu'est-ce que »", async () => {
    vi.stubEnv("SUJETS_MOTCLE_PAR_TYPE_ENABLED", "true");
    await selectKeywordRich({ vertical: "audits", contentType: "what_is_x" });
    expect(sql()).toContain("ILIKE");
  });

  it("allumé : un type sans préférence garde l'ordre habituel", async () => {
    vi.stubEnv("SUJETS_MOTCLE_PAR_TYPE_ENABLED", "true");
    await selectKeywordRich({ vertical: "audits", contentType: "blog_article" });
    expect(sql()).not.toContain("search_intent IN");
  });
});

describe("SUJ-S4 : pages ville, associations et collectivités, plus de « cabinet »", () => {
  const tous = () => VERTICALES.flatMap((v) => generateGeoKeywords(v, VILLE));

  it("éteint : modèles inchangés", () => {
    expect(tous().join("\n")).toContain("cabinet audit IA Rennes");
  });

  it("allumé : ni « cabinet » ni « diagnostic », associations et collectivités présentes", () => {
    vi.stubEnv("SUJETS_VILLES_ORGANISATIONS_ENABLED", "true");
    const texte = tous().join("\n");
    expect(texte).not.toMatch(/cabinet|diagnostic/i);
    expect(texte).toMatch(/association/);
    expect(texte).toMatch(/collectivité/);
    for (const kw of tous()) expect(evaluerSujetCible(kw), kw).toEqual({ accepte: true });
  });
});

describe("SUJ-S2 et S5 : nouveaux mots-clés", () => {
  const nouveaux = [...KW_S2_COMPARATIFS_DEFINITIONS, ...KW_S5_PROBLEMES];

  it("valides, dans la cible, sans doublon ni terme interdit", () => {
    expect(validateAllSeeds(nouveaux).errors).toEqual([]);
    const connus = new Set(ALL_KEYWORD_SEEDS.map((s) => s.keyword.toLowerCase()));
    for (const s of nouveaux) {
      expect(evaluerSujetCible(s.keyword), s.keyword).toEqual({ accepte: true });
      expect(connus.has(s.keyword.toLowerCase()), s.keyword).toBe(false);
      expect(s.keyword).not.toMatch(/diagnostic|cabinet|abonnement|gratuit|€|%/i);
    }
    expect(new Set(nouveaux.map((s) => s.keyword)).size).toBe(nouveaux.length);
  });

  it("comparatifs et « qu'est-ce que » présents ; temps et coût présents", () => {
    expect(KW_S2_COMPARATIFS_DEFINITIONS.some((s) => s.intent === "comparatif")).toBe(true);
    expect(KW_S2_COMPARATIFS_DEFINITIONS.some((s) => s.keyword.startsWith("qu'est-ce"))).toBe(true);
    expect(KW_S5_PROBLEMES.some((s) => /temps/.test(s.keyword))).toBe(true);
    expect(KW_S5_PROBLEMES.some((s) => /coût/.test(s.keyword))).toBe(true);
  });

  it("le vivier ne les reçoit que si leur interrupteur est allumé", async () => {
    expect(lotsAllumes({})).toEqual([]);
    expect(lotsAllumes({ SUJETS_MOTCLE_PAR_TYPE_ENABLED: "true" })).toEqual(
      KW_S2_COMPARATIFS_DEFINITIONS,
    );
    expect(lotsAllumes({ SUJETS_MOTS_CLES_PROBLEMES_ENABLED: "true" })).toEqual(KW_S5_PROBLEMES);
    vi.stubEnv("SUJETS_MOTS_CLES_PROBLEMES_ENABLED", "true");
    vi.resetModules();
    const allume = (await import("@/content/keywords/master")).ALL_KEYWORD_SEEDS;
    expect(allume).toHaveLength(ALL_KEYWORD_SEEDS.length + KW_S5_PROBLEMES.length);
  });
});

describe("SUJ-S2 : la préférence n'enferme pas le tirage (relecture 381)", () => {
  it.each(["vs_comparator", "what_is_x"])(
    "%s : un mot-clé adapté déjà pris récemment repasse dans l'ordre habituel",
    async (contentType) => {
      vi.stubEnv("SUJETS_MOTCLE_PAR_TYPE_ENABLED", "true");
      await selectKeywordRich({ vertical: "audits", contentType });
      const preference = sql().split("ORDER BY")[1]!.split("c.cluster_last")[0]!;
      const criteres = preference.match(/CASE WHEN/g)!.length;
      expect(preference.match(/k\.last_used_at IS NULL OR k\.last_used_at </g)).toHaveLength(
        criteres,
      );
    },
  );
});
