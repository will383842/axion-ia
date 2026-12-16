import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const capturerMessage = vi.fn();
vi.mock("@/lib/observability/sentry-capture", () => ({
  capturerMessage: (...a: unknown[]) => capturerMessage(...a),
}));

import {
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
