// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  alertesRobotsDiff,
  cheminAutorise,
  diffRobots,
  etapeRobotsDiff,
  lireRobotsTxt,
  parserRobots,
  ROBOTS_TEXTE_MAX,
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

describe("robots.txt — passe 2 : agents et encodage", () => {
  it("un groupe dont le nom est contenu dans « googlebot » ne le vise pas", () => {
    const g = parserRobots("User-agent: bot\nDisallow: /\n\nUser-agent: *\nAllow: /\n");
    expect(cheminAutorise(g, "googlebot", "/fr")).toBe(true);
    const vide = parserRobots("User-agent:\nDisallow: /\n\nUser-agent: *\nAllow: /\n");
    expect(cheminAutorise(vide, "googlebot", "/fr")).toBe(true);
    const casse = parserRobots("User-agent: GoogleBot/2.1\nDisallow: /fr/prive\n");
    expect(cheminAutorise(casse, "googlebot", "/fr/prive")).toBe(false);
  });
  it("motif en UTF-8 brut ou en %xx minuscules = chemin encodé de l'adresse du plan", () => {
    const chemin = new URL("https://exemple.test/fr/été").pathname;
    expect(
      cheminAutorise(parserRobots("User-agent: *\nDisallow: /fr/été\n"), "googlebot", chemin),
    ).toBe(false);
    expect(
      cheminAutorise(
        parserRobots("User-agent: *\nDisallow: /fr/%c3%a9t%c3%a9\n"),
        "googlebot",
        chemin,
      ),
    ).toBe(false);
    expect(
      cheminAutorise(parserRobots("User-agent: *\nDisallow: /fr/%7Ex\n"), "googlebot", "/fr/~x"),
    ).toBe(false);
  });
});

describe("robots.txt — passe 2 : lecture bornée", () => {
  it("corps qui ne finit jamais : « délai dépassé », pas d'attente infinie", async () => {
    const flux = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode("User-agent: *\n"));
      },
    });
    const fetcher = vi.fn().mockResolvedValue(new Response(flux)) as unknown as typeof fetch;
    expect(await lireRobotsTxt(fetcher, "exemple.test", 50)).toEqual({
      etat: "illisible",
      motif: "délai dépassé",
    });
  });
  it("corps trop long : coupé à la dernière ligne entière, jamais un « Disallow: / » tronqué", async () => {
    const debut = "User-agent: *\n" + "# remplissage\n".repeat(Math.ceil(ROBOTS_TEXTE_MAX / 14));
    const corps = debut.slice(0, ROBOTS_TEXTE_MAX - 11) + "Disallow: /fr/prive\n";
    const fetcher = vi.fn().mockResolvedValue(new Response(corps)) as unknown as typeof fetch;
    const l = await lireRobotsTxt(fetcher, "exemple.test");
    expect(l.etat).toBe("ok");
    const texte = l.etat === "ok" ? l.texte : "";
    expect(new TextEncoder().encode(texte).byteLength).toBeLessThanOrEqual(ROBOTS_TEXTE_MAX);
    expect(texte).not.toMatch(/Disallow/);
    expect(cheminAutorise(parserRobots(texte), "googlebot", "/fr")).toBe(true);
  });
});
