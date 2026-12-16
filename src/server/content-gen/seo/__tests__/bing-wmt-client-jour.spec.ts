import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const capturerMessage = vi.fn();
vi.mock("@/lib/observability/sentry-capture", () => ({
  capturerMessage: (...a: unknown[]) => capturerMessage(...a),
}));

import {
  bingWmtGetCrawlStats,
  bingWmtGetQuota,
  bingWmtGetUrlInfo,
  bingWmtGetCrawlIssues,
  bingWmtGetFeeds,
  bingWmtGetRankAndTrafficStats,
  bingWmtGetUserSites,
} from "../bing-wmt-client";

const CLE = "cle-de-test-0000";
const reponse = (d: unknown, status = 200) =>
  new Response(JSON.stringify({ d }), { status, headers: { "content-type": "application/json" } });

const CAS = [
  {
    nom: "GetCrawlIssues",
    appel: bingWmtGetCrawlIssues,
    brut: [{ Url: "https://axion-ia.com/a", HttpCode: 404, Issues: 2, InLinks: 3 }],
    attendu: [{ url: "https://axion-ia.com/a", codeHttp: 404, problemes: 2, liensEntrants: 3 }],
  },
  {
    nom: "GetFeeds",
    appel: bingWmtGetFeeds,
    brut: [
      { Url: "https://axion-ia.com/sitemap.xml", Type: "Sitemap", Status: "Success", FileSize: 12 },
    ],
    attendu: [
      {
        url: "https://axion-ia.com/sitemap.xml",
        type: "Sitemap",
        statut: "Success",
        derniereLecture: null,
        taille: 12,
      },
    ],
  },
  {
    nom: "GetRankAndTrafficStats",
    appel: bingWmtGetRankAndTrafficStats,
    brut: [{ Date: "/Date(1764288000000)/", Clicks: 4, Impressions: 40 }],
    attendu: [{ date: new Date(1764288000000), clics: 4, impressions: 40 }],
  },
  {
    nom: "GetUserSites",
    appel: bingWmtGetUserSites,
    brut: [{ Url: "https://axion-ia.com", IsVerified: true }],
    attendu: [{ url: "https://axion-ia.com", verifie: true }],
  },
] as const;

describe("client Bing : relevé quotidien", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let sortie: string;
  beforeEach(() => {
    process.env["BING_WMT_API_KEY"] = CLE;
    capturerMessage.mockClear();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sortie = "";
    for (const m of ["error", "log", "warn"] as const) {
      vi.spyOn(console, m).mockImplementation((...a: unknown[]) => {
        sortie += a.map(String).join(" ");
      });
    }
  });
  afterEach(() => {
    delete process.env["BING_WMT_API_KEY"];
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  for (const c of CAS) {
    describe(c.nom, () => {
      it("200 : lignes lues, bonne méthode appelée", async () => {
        fetchMock.mockResolvedValue(reponse(c.brut));
        expect(await c.appel()).toEqual(c.attendu);
        expect(String(fetchMock.mock.calls[0]![0])).toContain(`/${c.nom}?`);
      });
      for (const status of [401, 500]) {
        it(`${status} : null, la clé n'apparaît ni en console ni dans capturerMessage`, async () => {
          fetchMock.mockResolvedValue(reponse(null, status));
          expect(await c.appel()).toBeNull();
          expect(sortie).not.toContain(CLE);
          expect(JSON.stringify(capturerMessage.mock.calls)).not.toContain(CLE);
        });
      }
      it("erreur réseau : null, sans clé ni URL dans les journaux", async () => {
        fetchMock.mockRejectedValue(new Error(`boom https://x/?apikey=${CLE}`));
        expect(await c.appel()).toBeNull();
        expect(sortie).not.toContain(CLE);
        expect(sortie).not.toContain("apikey");
      });
      it("clé absente : null sans fetch", async () => {
        delete process.env["BING_WMT_API_KEY"];
        expect(await c.appel()).toBeNull();
        expect(fetchMock).not.toHaveBeenCalled();
      });
    });
  }
});

describe("client Bing : GetUrlInfo, GetCrawlStats, quota (forme documentée)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let sortie: string;
  beforeEach(() => {
    process.env["BING_WMT_API_KEY"] = CLE;
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    sortie = "";
    for (const m of ["error", "log", "warn"] as const) {
      vi.spyOn(console, m).mockImplementation((...a: unknown[]) => {
        sortie += a.map(String).join(" ");
      });
    }
  });
  afterEach(() => {
    delete process.env["BING_WMT_API_KEY"];
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("GetUrlInfo : lit HttpStatus et LastCrawledDate, pas d'indexation", async () => {
    fetchMock.mockResolvedValue(
      reponse({
        HttpStatus: 200,
        LastCrawledDate: "/Date(1764288000000)/",
        DiscoveryDate: "/Date(1764000000000)/",
        DocumentSize: 1234,
        AnchorCount: 3,
        IsPage: true,
      }),
    );
    const r = await bingWmtGetUrlInfo("https://axion-ia.com/a");
    expect(r).toEqual({
      url: "https://axion-ia.com/a",
      explored: true,
      httpStatus: 200,
      anchorCount: 3,
      documentSize: 1234,
      lastCrawled: new Date(1764288000000),
    });
    expect(r).not.toHaveProperty("indexed");
    expect(fetchMock.mock.calls[0]![1].signal).toBeInstanceOf(AbortSignal);
  });

  it("GetUrlInfo : date absente, vide ou invalide = non explorée, statut manquant = null", async () => {
    for (const d of [{}, { LastCrawledDate: "" }, { LastCrawledDate: "n'importe quoi" }]) {
      fetchMock.mockResolvedValue(reponse(d));
      const r = await bingWmtGetUrlInfo("https://axion-ia.com/a");
      expect(r?.explored).toBe(false);
      expect(r?.httpStatus).toBeNull();
    }
  });

  it("GetUrlInfo : DateTime.MinValue de Bing = jamais exploré, pas une date", async () => {
    fetchMock.mockResolvedValue(
      reponse({ HttpStatus: 0, LastCrawledDate: "/Date(-62135568000000-0800)/" }),
    );
    const r = await bingWmtGetUrlInfo("https://axion-ia.com/a");
    expect(r?.explored).toBe(false);
    expect(r).not.toHaveProperty("lastCrawled");
  });

  it("quota en échec : statut HTTP journalisé, jamais la clé", async () => {
    fetchMock.mockResolvedValue(reponse(null, 429));
    expect(await bingWmtGetQuota()).toBeNull();
    expect(sortie).toContain("429");
    expect(sortie).not.toContain(CLE);
  });

  it("GetUrlInfo : l'URL de la page n'est pas journalisée", async () => {
    fetchMock.mockResolvedValue(reponse(null, 500));
    await bingWmtGetUrlInfo("https://axion-ia.com/page-secrete");
    expect(sortie).toContain("500");
    expect(sortie).not.toContain("page-secrete");
    expect(sortie).not.toContain(CLE);
  });

  it("GetCrawlStats : aucune troncature, dates réelles, champ manquant = null", async () => {
    const lignes = Array.from({ length: 40 }, (_, i) => ({
      Date: `/Date(${1_764_000_000_000 + i * 86_400_000})/`,
      CrawledPages: i,
    }));
    fetchMock.mockResolvedValue(reponse(lignes));
    const r = await bingWmtGetCrawlStats();
    expect(r).toHaveLength(40);
    expect(r![39]!.date).toEqual(new Date(1_764_000_000_000 + 39 * 86_400_000));
    expect(r![0]!.crawlErrors).toBeNull();
    expect(r![0]!.inIndex).toBeNull();
    expect(fetchMock.mock.calls[0]![1].signal).toBeInstanceOf(AbortSignal);
  });

  it("quota : champ manquant = null, délai d'attente posé", async () => {
    fetchMock.mockResolvedValue(reponse({ DailyQuota: 10 }));
    expect(await bingWmtGetQuota()).toEqual({ dailyQuota: 10, monthlyQuota: null });
    expect(fetchMock.mock.calls[0]![1].signal).toBeInstanceOf(AbortSignal);
  });

  describe("garanties de lecture", () => {
    it("GetCrawlStats : plus de 28 lignes croissantes, aucune perdue ni la plus récente", async () => {
      const brut = Array.from({ length: 40 }, (_, i) => ({
        Date: `/Date(${1_700_000_000_000 + i * 86_400_000})/`,
        CrawledPages: i,
      }));
      fetchMock.mockResolvedValue(reponse(brut));
      const r = (await bingWmtGetCrawlStats())!;
      expect(r).toHaveLength(40);
      expect(Math.max(...r.map((x) => x.date.getTime()))).toBe(1_700_000_000_000 + 39 * 86_400_000);
    });

    it("délai de 15 s sur GetUrlInfo, GetCrawlStats et le quota ; URL de page jamais journalisée", async () => {
      const spy = vi.spyOn(AbortSignal, "timeout");
      fetchMock.mockResolvedValue(reponse(null, 500));
      await bingWmtGetUrlInfo("https://axion-ia.com/page-inventee");
      await bingWmtGetCrawlStats();
      await bingWmtGetQuota();
      expect(spy).toHaveBeenCalledTimes(3);
      expect(spy).toHaveBeenCalledWith(15_000);
      expect(sortie).not.toContain("page-inventee");
    });

    it("quota absent : null, pas 0", async () => {
      fetchMock.mockResolvedValue(reponse({ MonthlyQuota: 300 }));
      expect(await bingWmtGetQuota()).toEqual({ dailyQuota: null, monthlyQuota: 300 });
    });
  });
});
