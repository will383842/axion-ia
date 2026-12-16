// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  alertesRobotsDiff,
  cheminAutorise,
  diffRobots,
  etapeRobotsDiff,
  parserRobots,
  robotsDiffActif,
} from "../robots-diff";

const SAIN =
  "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nSitemap: https://exemple.test/sitemap.xml\n";
const PLAN = ["/fr", "/fr/blog/un-article", "/fr/carrieres"];

describe("robots.txt — parseur et correspondance", () => {
  it("le motif le plus long gagne, Allow à égalité, jokers et ancre", () => {
    const g = parserRobots("User-agent: *\nDisallow: /fr/\nAllow: /fr/blog/\nDisallow: /*.pdf$\n");
    expect(cheminAutorise(g, "googlebot", "/fr/carrieres")).toBe(false);
    expect(cheminAutorise(g, "googlebot", "/fr/blog/x")).toBe(true);
    expect(cheminAutorise(g, "googlebot", "/doc/a.pdf")).toBe(false);
    expect(cheminAutorise(g, "googlebot", "/doc/a.pdfx")).toBe(true);
  });
  it("un groupe propre à l'agent remplace le groupe « * »", () => {
    const g = parserRobots(
      "User-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nDisallow: /prive\n",
    );
    expect(cheminAutorise(g, "googlebot", "/fr")).toBe(true);
    expect(cheminAutorise(g, "autre", "/fr")).toBe(false);
  });
  it("une ligne inconnue entre deux User-agent ne coupe pas le groupe (Crawl-delay)", () => {
    const g = parserRobots(
      "User-agent: Googlebot\nCrawl-delay: 1\nUser-agent: Bingbot\nDisallow: /fr/\n",
    );
    expect(cheminAutorise(g, "googlebot", "/fr/carrieres")).toBe(false);
  });
  it("Disallow vide = aucune restriction", () => {
    expect(cheminAutorise(parserRobots("User-agent: *\nDisallow:\n"), "googlebot", "/fr")).toBe(
      true,
    );
  });
});

describe("alertes robots.txt (O1-r)", () => {
  it("robots identique et plan libre → rien", () => {
    expect(
      alertesRobotsDiff({
        lecture: { etat: "ok", texte: SAIN },
        precedent: SAIN,
        cheminsPlan: PLAN,
      }),
    ).toEqual([]);
  });
  it("premier passage : pas de « changé »", () => {
    expect(
      alertesRobotsDiff({
        lecture: { etat: "ok", texte: SAIN },
        precedent: null,
        cheminsPlan: PLAN,
      }),
    ).toEqual([]);
  });
  it("règle ajoutée → alerte grave « changé », diff lisible", () => {
    const apres = SAIN + "Disallow: /fr/blog\n";
    expect(diffRobots(SAIN, apres).ajoutees).toEqual(["*|disallow|/fr/blog"]);
    const a = alertesRobotsDiff({
      lecture: { etat: "ok", texte: apres },
      precedent: SAIN,
      cheminsPlan: ["/fr"],
    });
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ grave: true });
    expect(a[0]!.cle).toMatch(/^robots-change-[0-9a-f]{8}$/);
    expect(a[0]!.quoi).toContain("+ * disallow /fr/blog");
  });
  it("Disallow couvrant une adresse du plan → alerte « plan bloqué »", () => {
    const a = alertesRobotsDiff({
      lecture: { etat: "ok", texte: SAIN + "Disallow: /fr/carrieres\n" },
      precedent: SAIN + "Disallow: /fr/carrieres\n",
      cheminsPlan: PLAN,
    });
    expect(a.map((x) => x.cle)).toEqual(["robots-plan-bloque"]);
    expect(a[0]!.quoi).toContain("/fr/carrieres");
  });
  it("ligne Sitemap retirée → « changé »", () => {
    const sans = SAIN.replace("Sitemap: https://exemple.test/sitemap.xml\n", "");
    expect(diffRobots(SAIN, sans).retirees).toEqual(["sitemap||https://exemple.test/sitemap.xml"]);
  });
  it("lecture impossible → « illisible », jamais « changé »", () => {
    const a = alertesRobotsDiff({
      lecture: { etat: "illisible", motif: "réponse 503" },
      precedent: SAIN,
      cheminsPlan: PLAN,
    });
    expect(a.map((x) => x.cle)).toEqual(["robots-illisible"]);
  });
});

describe("étape du passage quotidien", () => {
  const fabrique = (corps: string, status = 200, stocke: string | null = SAIN) => {
    const upsert = vi.fn().mockResolvedValue({});
    const prisma = {
      contentGenConfig: {
        findUnique: vi
          .fn()
          .mockResolvedValue(stocke === null ? null : { value: { texte: stocke } }),
        upsert,
      },
    } as never;
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(corps, { status })) as unknown as typeof fetch;
    return { prisma, upsert, fetcher };
  };
  const deps = (f: ReturnType<typeof fabrique>, env: Record<string, string>) => ({
    prisma: f.prisma,
    fetcher: f.fetcher,
    env,
    maintenant: new Date("2026-12-16T05:00:00Z"),
    urlsPlan: async () => ["https://axion-ia.com/fr"],
  });

  it("interrupteur éteint : aucun appel, aucune écriture", async () => {
    const f = fabrique(SAIN);
    expect(robotsDiffActif({ SEO_ROBOTS_DIFF_ENABLED: "TRUE" })).toBe(false);
    expect(await etapeRobotsDiff(deps(f, {}))).toEqual([]);
    expect(f.fetcher).not.toHaveBeenCalled();
    expect(f.upsert).not.toHaveBeenCalled();
  });
  it("changement détecté puis enregistré", async () => {
    const f = fabrique(SAIN + "Disallow: /x\n");
    const a = await etapeRobotsDiff(deps(f, { SEO_ROBOTS_DIFF_ENABLED: "true" }));
    expect(a).toHaveLength(1);
    expect(f.upsert).toHaveBeenCalledTimes(1);
  });
  it("la requête de l'adresse du plan compte : Disallow: /*?page= la bloque", async () => {
    const f = fabrique(SAIN + "Disallow: /*?page=\n");
    const a = await etapeRobotsDiff({
      ...deps(f, { SEO_ROBOTS_DIFF_ENABLED: "true" }),
      urlsPlan: async () => ["https://axion-ia.com/fr/blog?page=2"],
    });
    expect(a.map((x) => x.cle)).toContain("robots-plan-bloque");
  });
  it("5xx : alerte « illisible » et la référence n'est PAS écrasée", async () => {
    const f = fabrique("erreur", 503);
    const a = await etapeRobotsDiff(deps(f, { SEO_ROBOTS_DIFF_ENABLED: "true" }));
    expect(a.map((x) => x.cle)).toEqual(["robots-illisible"]);
    expect(f.upsert).not.toHaveBeenCalled();
  });
});
