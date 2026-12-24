import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  agregerParSemaine,
  analyserDateBing,
  tacheBingReleve,
  tacheBingReleveJour,
  ECHANTILLON_MAX,
  MOTIF_CLE_ABSENTE,
  type LignePageBing,
} from "../releve";

const CLE_FICTIVE = "cle-de-test-0123456789";

function prismaFictif() {
  const upsert = vi.fn(async () => ({}));
  return {
    upsert,
    prisma: {
      bingPageSemaine: { upsert },
      $transaction: async (ops: ReadonlyArray<Promise<unknown>>) => Promise.all(ops),
    } as never,
  };
}

const jour = (ms: number, page: string, clics: number, imp: number, pos: number) =>
  ({ page, date: new Date(ms), clics, impressions: imp, position: pos }) satisfies LignePageBing;

describe("relevé Bing (P17)", () => {
  beforeEach(() => {
    delete process.env["BING_RELEVE_ENABLED"];
    delete process.env["BING_WMT_API_KEY"];
  });
  afterEach(() => vi.restoreAllMocks());

  it("analyse les dates « /Date(ms)/ » de l'API et refuse le reste", () => {
    expect(analyserDateBing("/Date(1764288000000)/")?.toISOString()).toBe(
      "2025-11-28T00:00:00.000Z",
    );
    expect(analyserDateBing("/Date(1764288000000-0800)/")?.getTime()).toBe(1764288000000);
    expect(analyserDateBing("n'importe quoi")).toBeNull();
    expect(analyserDateBing(42)).toBeNull();
  });

  it("agrège par semaine (lundi) et par page, position pondérée par les impressions", () => {
    const lundi = Date.UTC(2026, 10, 23); // lundi 23/11/2026
    const r = agregerParSemaine([
      jour(lundi, "https://axion-ia.com/fr/a", 1, 10, 2),
      jour(lundi + 3 * 86_400_000, "https://axion-ia.com/fr/a", 2, 30, 4),
      jour(lundi + 7 * 86_400_000, "https://axion-ia.com/fr/a", 0, 5, 9),
    ]);
    expect(r).toHaveLength(2);
    const s1 = r.find((x) => x.semaine === "2026-11-23");
    expect(s1).toMatchObject({ page: "/fr/a", clics: 3, impressions: 40 });
    expect(s1?.positionSum).toBeCloseTo(2 * 10 + 4 * 30);
  });

  it("éteint par défaut : aucune lecture, aucun appel réseau, aucune écriture", async () => {
    process.env["BING_WMT_API_KEY"] = CLE_FICTIVE;
    const lire = vi.fn();
    const { upsert, prisma } = prismaFictif();
    const r = await tacheBingReleve({ prisma, lirePages: lire });
    expect(r).toEqual({ issue: "saute", motif: "bing_releve_eteint" });
    expect(lire).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("allumé sans clé : saute avec le motif « clé Bing absente du worker »", async () => {
    process.env["BING_RELEVE_ENABLED"] = "true";
    const lire = vi.fn();
    const r = await tacheBingReleve({ prisma: prismaFictif().prisma, lirePages: lire });
    expect(r).toEqual({ issue: "saute", motif: "clé Bing absente du worker" });
    expect(lire).not.toHaveBeenCalled();
  });

  it("allumé avec clé : écrit les semaines, sans jamais journaliser la clé", async () => {
    process.env["BING_RELEVE_ENABLED"] = "true";
    process.env["BING_WMT_API_KEY"] = CLE_FICTIVE;
    const journaux: string[] = [];
    for (const m of ["log", "warn", "error"] as const) {
      vi.spyOn(console, m).mockImplementation((...a) => void journaux.push(a.join(" ")));
    }
    const { upsert, prisma } = prismaFictif();
    const r = await tacheBingReleve({
      prisma,
      lirePages: async () => [jour(Date.UTC(2026, 10, 23), "https://axion-ia.com/fr/a", 1, 10, 2)],
    });
    expect(r).toEqual({ issue: "fait", pages: 1, semaines: 1 });
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(journaux.join("\n")).not.toContain(CLE_FICTIVE);
  });

  it("lecture indisponible (null) : saute sans écrire", async () => {
    process.env["BING_RELEVE_ENABLED"] = "true";
    process.env["BING_WMT_API_KEY"] = CLE_FICTIVE;
    const { upsert, prisma } = prismaFictif();
    const r = await tacheBingReleve({ prisma, lirePages: async () => null });
    expect(r).toEqual({ issue: "saute", motif: "lecture Bing indisponible" });
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe("tacheBingReleveJour (P-bing-5)", () => {
  const lectures = () => ({
    quota: vi.fn(async () => ({ dailyQuota: 10, monthlyQuota: 300 })),
    statsExploration: vi.fn(async () => [
      { date: new Date(1), pagesCrawled: 5, crawlErrors: 1, inIndex: 4 },
    ]),
    erreursExploration: vi.fn(async () => [{ problemes: 2 }]),
    plans: vi.fn(async () => [{ statut: "Success" }]),
    trafic: vi.fn(async () => [{ date: new Date(1_764_288_000_000), clics: 1, impressions: 9 }]),
    infoUrl: vi.fn(async () => ({ explored: true })),
  });
  const base = (lire: ReturnType<typeof lectures>, nbPages = 80) => {
    const upsert = vi.fn((a: unknown) => a);
    const $transaction = vi.fn(async () => []);
    return {
      upsert,
      $transaction,
      deps: {
        prisma: {
          seoMotifJour: { upsert },
          bingPageSemaine: {
            findMany: vi.fn(async (a: { take: number }) =>
              Array.from({ length: Math.min(nbPages, a.take) }, (_, i) => ({ page: `/p${i}` })),
            ),
          },
          $transaction,
        },
        lire,
      } as never,
    };
  };

  beforeEach(() => {
    delete process.env["BING_RELEVE_ENABLED"];
    delete process.env["BING_WMT_API_KEY"];
  });
  afterEach(() => {
    delete process.env["BING_RELEVE_ENABLED"];
    delete process.env["BING_WMT_API_KEY"];
  });

  it("éteinte : aucune lecture, aucun fetch", async () => {
    process.env["BING_WMT_API_KEY"] = "k";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const lire = lectures();
    const { deps, $transaction } = base(lire);
    expect(await tacheBingReleveJour(deps)).toEqual({
      issue: "saute",
      motif: "bing_releve_eteint",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    for (const f of Object.values(lire)) expect(f).not.toHaveBeenCalled();
    expect($transaction).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("allumée sans clé : saute sans lecture", async () => {
    process.env["BING_RELEVE_ENABLED"] = "true";
    const lire = lectures();
    const r = await tacheBingReleveJour(base(lire).deps);
    expect(r).toEqual({ issue: "saute", motif: MOTIF_CLE_ABSENTE });
    expect(lire.quota).not.toHaveBeenCalled();
  });

  it("allumée : écrit les compteurs, échantillon borné à 50", async () => {
    process.env["BING_RELEVE_ENABLED"] = "true";
    process.env["BING_WMT_API_KEY"] = "k";
    const lire = lectures();
    const { deps, upsert } = base(lire, 80);
    const r = await tacheBingReleveJour(deps);
    expect(r.issue).toBe("fait");
    expect(lire.infoUrl).toHaveBeenCalledTimes(50);
    expect(ECHANTILLON_MAX).toBe(50);
    expect(upsert).toHaveBeenCalled();
    const motifs = upsert.mock.calls.map(
      (c) => (c[0] as { create: { motif: string } }).create.motif,
    );
    expect(motifs).toContain("quota_soumission_jour");
    expect(motifs).toContain("echantillon_explorees");
  });

  it("prend la date la plus récente (comparée en dates) et ignore les compteurs null", async () => {
    process.env["BING_RELEVE_ENABLED"] = "true";
    process.env["BING_WMT_API_KEY"] = "k";
    const lire = lectures();
    lire.statsExploration = vi.fn(async () => [
      ...Array.from({ length: 40 }, (_, i) => ({
        date: new Date(1_764_000_000_000 + i * 86_400_000),
        pagesCrawled: i as number | null,
        crawlErrors: null as number | null,
        inIndex: 7 as number | null,
      })),
    ]);
    const { deps, upsert } = base(lire, 3);
    await tacheBingReleveJour(deps);
    const lu = (m: string) =>
      upsert.mock.calls
        .map((c) => (c[0] as { create: { motif: string; nombre: number } }).create)
        .find((c) => c.motif === m);
    expect(lu("exploration_pages")?.nombre).toBe(39);
    expect(lu("exploration_erreurs")).toBeUndefined();
  });

  it("Issues est un drapeau : un comptage de pages par drapeau, pas de somme", async () => {
    process.env["BING_RELEVE_ENABLED"] = "true";
    process.env["BING_WMT_API_KEY"] = "k";
    const lire = lectures();
    lire.erreursExploration = vi.fn(async () => [
      { problemes: 4 },
      { problemes: 4 | 8 },
      { problemes: 1 },
      { problemes: 16 },
    ]);
    const { deps, upsert } = base(lire, 3);
    await tacheBingReleveJour(deps);
    const lus = new Map(
      upsert.mock.calls.map((c) => {
        const x = (c[0] as { create: { motif: string; nombre: number } }).create;
        return [x.motif, x.nombre] as const;
      }),
    );
    expect(lus.get("pages_en_erreur")).toBe(4);
    expect(lus.get("pages_issue_4xx")).toBe(2);
    expect(lus.get("pages_issue_5xx")).toBe(1);
    expect(lus.get("pages_issue_301")).toBe(1);
    expect(lus.get("pages_issue_302")).toBe(0);
    expect(lus.get("pages_issue_robots")).toBe(1);
    expect(lus.has("problemes_exploration")).toBe(false);
  });

  it("GetUrlInfo : arrêt après 3 échecs consécutifs ; un succès remet le compte à zéro", async () => {
    process.env["BING_RELEVE_ENABLED"] = "true";
    process.env["BING_WMT_API_KEY"] = "k";
    const lire = lectures();
    lire.infoUrl = vi.fn(async () => null) as never;
    await tacheBingReleveJour(base(lire, 50).deps);
    expect(lire.infoUrl).toHaveBeenCalledTimes(3);

    const suite = [null, null, { explored: true }, null, null, null, { explored: true }];
    const lire2 = lectures();
    let i = 0;
    lire2.infoUrl = vi.fn(async () => suite[i++] ?? null) as never;
    await tacheBingReleveJour(base(lire2, 50).deps);
    expect(lire2.infoUrl).toHaveBeenCalledTimes(6);
  });

  it("branche le relevé élargi avec des adresses absolues, sans perdre le relevé s'il échoue", async () => {
    process.env["BING_RELEVE_ENABLED"] = "true";
    process.env["BING_WMT_API_KEY"] = "k";
    const elargi = vi.fn(async (_p: ReadonlyArray<string>) => {
      throw new Error("x");
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { deps, $transaction } = base({ ...lectures(), elargi } as never, 2);
    const r = await tacheBingReleveJour(Object.assign(deps, { siteUrl: "https://exemple.test/" }));
    expect(elargi).toHaveBeenCalledWith(["https://exemple.test/p0", "https://exemple.test/p1"]);
    expect(r.issue).toBe("fait");
    expect($transaction).toHaveBeenCalled();
  });

  it("toutes lectures indisponibles : saute, aucune écriture", async () => {
    process.env["BING_RELEVE_ENABLED"] = "true";
    process.env["BING_WMT_API_KEY"] = "k";
    const lire = {
      quota: vi.fn(async () => null),
      statsExploration: vi.fn(async () => null),
      erreursExploration: vi.fn(async () => null),
      plans: vi.fn(async () => null),
      trafic: vi.fn(async () => null),
      infoUrl: vi.fn(async () => null),
    };
    const { deps, $transaction } = base(lire as never, 3);
    expect(await tacheBingReleveJour(deps)).toEqual({
      issue: "saute",
      motif: "lecture Bing indisponible",
    });
    expect($transaction).not.toHaveBeenCalled();
  });
});
