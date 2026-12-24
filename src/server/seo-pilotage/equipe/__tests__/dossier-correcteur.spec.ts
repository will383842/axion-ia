// @vitest-environment node
// O5-r : le dossier de passage porte `correcteur`, le résultat de `planifierPr`.
import { afterEach, describe, expect, it, vi } from "vitest";

import { construireDossier } from "../dossier";

const NOW = new Date("2026-10-31T09:00:00.000Z");
const T0 = new Date("2026-09-25T00:00:00.000Z");
const j = (n: number) => new Date(T0.getTime() + n * 864e5);
const HORS_PLAN = ["/fr/blog/nouveau", "/fr/guides/autre"];

function prisma(pagesEfficaces: number) {
  const vide = {
    findMany: vi.fn().mockResolvedValue([]),
    findUnique: vi.fn().mockResolvedValue(null),
    groupBy: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
  };
  const pages = Array.from({ length: pagesEfficaces }, (_, i) => `/fr/blog/p${i}`);
  const inspection = (chemin: string, jour: number, couverture: string) => ({
    chemin,
    inspecteLe: j(jour),
    couverture,
    canoniqueGoogle: null,
    canoniqueDeclaree: null,
    robotsTxtState: null,
    pageFetchState: null,
    indexingState: null,
    dernierPassageRobot: j(jour - 1),
    richResultsResult: null,
  });
  const config = {
    ...vide,
    findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
      where.key === "seo:ecart-plan"
        ? {
            value: {
              jour: "2026-10-30",
              horsPlan: { total: HORS_PLAN.length, chemins: HORS_PLAN },
              retireesAuPlan: { total: 0, chemins: [] },
            },
          }
        : null,
    ),
  };
  return {
    gscImportRun: vide,
    gscPageJour: vide,
    gscRequete: vide,
    gscPageRequeteJour: vide,
    seoOpportunite: vide,
    geoPanelReponse: vide,
    robotIaJour: vide,
    bingPageSemaine: vide,
    rendezVousArrivee: vide,
    contentGenConfig: config,
    seoModification: {
      ...vide,
      findMany: vi.fn().mockResolvedValue(
        pages.map((p) => ({
          url: p,
          origine: "recette:absente_du_plan",
          appliqueeLe: T0,
          annuleeLe: null,
          mesureApres: null,
        })),
      ),
    },
    gscInspection: {
      ...vide,
      findMany: vi.fn(async ({ distinct }: { distinct?: string[] }) =>
        distinct
          ? []
          : pages.flatMap((p) => [
              inspection(p, -5, "Crawled - currently not indexed"),
              inspection(p, 10, "Submitted and indexed"),
            ]),
      ),
    },
  };
}

const correcteur = async (p: ReturnType<typeof prisma>) =>
  (await construireDossier(p as never, "2026-S44", NOW)).correcteur;

describe("dossier : section correcteur (O5-r)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("éteint : aucune correction", async () => {
    vi.stubEnv("SEO_CORRECTEUR_ENABLED", "");
    expect(await correcteur(prisma(3))).toEqual({ pr: [], ecartes: [] });
  });

  it("recette jamais éprouvée : écartée", async () => {
    vi.stubEnv("SEO_CORRECTEUR_ENABLED", "true");
    expect(await correcteur(prisma(0))).toEqual({
      pr: [],
      ecartes: [{ cause: "absente_du_plan", motif: "non_eprouvee" }],
    });
  });

  it("recette efficace : seules les pages du type de page éprouvé partent en PR", async () => {
    vi.stubEnv("SEO_CORRECTEUR_ENABLED", "true");
    expect(await correcteur(prisma(3))).toEqual({
      pr: [{ cause: "absente_du_plan", pages: ["/fr/blog/nouveau"] }],
      ecartes: [{ cause: "absente_du_plan", motif: "non_eprouvee" }],
    });
  });

  it("aucun relevé d'écart au plan : « indisponible », jamais une liste vide", async () => {
    vi.stubEnv("SEO_CORRECTEUR_ENABLED", "true");
    const p = prisma(3);
    p.contentGenConfig.findUnique = vi.fn(async () => null) as never;
    expect(await correcteur(p)).toBe("indisponible");
  });
});
