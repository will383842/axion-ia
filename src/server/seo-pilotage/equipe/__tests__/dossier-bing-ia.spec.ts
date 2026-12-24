// P-bing-7 : le dossier de l'équipe porte le dépôt « AI Performance » de Bing, lu par R6 (GEO).
import { afterEach, describe, expect, it, vi } from "vitest";

import { construireDossier } from "../dossier";

const NOW = new Date("2026-12-23T10:00:00Z");
const IMPORT = {
  source: "bing",
  importeLe: "2026-12-20T10:00:00Z",
  empreinte: "x",
  nbLignes: 2,
  nbRefusees: 0,
  debut: "2026-11-01",
  fin: "2026-11-30",
  total: { clics: null, impressions: null, citations: 7 },
  parJour: [],
  pages: [{ page: "/fr/audit", clics: null, impressions: null, citations: 7 }],
};

function prisma(lireIa: () => Promise<unknown>) {
  const vide = {
    findMany: vi.fn().mockResolvedValue([]),
    findUnique: vi.fn().mockResolvedValue(null),
    groupBy: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
  };
  const config = {
    ...vide,
    findUnique: vi.fn(({ where }: { where: { key: string } }) =>
      where.key === "seo:ia-generative-bing" ? lireIa() : Promise.resolve(null),
    ),
  };
  return {
    gscImportRun: vide,
    gscPageJour: vide,
    gscRequete: vide,
    gscPageRequeteJour: vide,
    gscInspection: vide,
    seoOpportunite: vide,
    seoModification: vide,
    contentGenConfig: config,
    geoPanelReponse: vide,
    robotIaJour: vide,
    bingPageSemaine: vide,
    rendezVousArrivee: vide,
  };
}
const bingIa = async (lire: () => Promise<unknown>) => {
  const d = await construireDossier(prisma(lire) as never, "2026-S52", NOW);
  return (d.geo as Record<string, unknown>)["bingAiPerformance"];
};

describe("dossier : Bing AI Performance", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("interrupteur absent : la section n'existe pas", async () => {
    vi.stubEnv("SEO_DOSSIER_BING_IA_ENABLED", "");
    expect(await bingIa(async () => ({ value: IMPORT }))).toBeUndefined();
  });

  it("allumé : total et pages citées du dernier dépôt", async () => {
    vi.stubEnv("SEO_DOSSIER_BING_IA_ENABLED", "true");
    expect(await bingIa(async () => ({ value: IMPORT }))).toEqual({
      perime: false,
      importeLe: IMPORT.importeLe,
      debut: "2026-11-01",
      fin: "2026-11-30",
      citations: 7,
      pages: [{ page: "/fr/audit", citations: 7 }],
    });
  });

  it("allumé : rien déposé, illisible ou base en panne = « indisponible », jamais zéro", async () => {
    vi.stubEnv("SEO_DOSSIER_BING_IA_ENABLED", "true");
    expect(await bingIa(async () => null)).toBe("indisponible");
    expect(await bingIa(async () => ({ value: { n: 1 } }))).toBe("indisponible");
    expect(
      await bingIa(async () => {
        throw new Error("panne");
      }),
    ).toBe("indisponible");
  });
});
