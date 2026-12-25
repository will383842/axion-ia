import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bingWmtGetKeywordStats, MOTIF_QUOTA_BING } from "../bing-wmt-client";

const CLE = "cle-bing-secrete-123";
const fetchMock = vi.fn();

function reponse(status: number, corps: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => corps } as Response;
}

describe("bingWmtGetKeywordStats (F158)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    process.env["BING_WMT_API_KEY"] = CLE;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env["BING_WMT_API_KEY"];
    vi.restoreAllMocks();
  });

  it("clé absente : null, aucun appel réseau", async () => {
    delete process.env["BING_WMT_API_KEY"];
    expect(await bingWmtGetKeywordStats("audit ia")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("réponse type : lignes lues ; date mal formée ou champ absent ignorés", async () => {
    fetchMock.mockResolvedValue(
      reponse(200, {
        d: [
          { Date: "/Date(1764288000000)/", Impressions: 120, BroadImpressions: 999 },
          { Date: "/Date(1764892800000+0000)/", Impressions: 80 },
          { Date: "pas une date", Impressions: 5 },
          { Date: "/Date(1765497600000)/" },
          { Date: "/Date(1765497600000)/", Impressions: "12" },
        ],
      }),
    );
    const r = await bingWmtGetKeywordStats("audit ia");
    expect(r).toEqual({
      lignes: [
        { semaine: new Date(1764288000000), impressions: 120 },
        { semaine: new Date(1764892800000), impressions: 80 },
      ],
    });
    const url = String(fetchMock.mock.calls[0]![0]);
    expect(url).toContain("GetKeywordStats");
    expect(url).toContain("country=fr");
    expect(url).toContain("language=fr-FR");
  });

  it("forme inattendue : null", async () => {
    fetchMock.mockResolvedValue(reponse(200, { d: { autre: 1 } }));
    expect(await bingWmtGetKeywordStats("x")).toBeNull();
  });

  it("429 : quota distinct de null ; 500 : null", async () => {
    fetchMock.mockResolvedValueOnce(reponse(429, {}));
    expect(await bingWmtGetKeywordStats("x")).toEqual({ quota: true });
    fetchMock.mockResolvedValueOnce(reponse(500, {}));
    expect(await bingWmtGetKeywordStats("x")).toBeNull();
    expect(MOTIF_QUOTA_BING).toBe("quota_bing");
  });

  it("la clé n'apparaît dans aucun appel à console.*, même si fetch jette", async () => {
    const e = vi.spyOn(console, "error").mockImplementation(() => {});
    const l = vi.spyOn(console, "log").mockImplementation(() => {});
    const w = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(reponse(500, {}));
    fetchMock.mockResolvedValueOnce(reponse(429, {}));
    fetchMock.mockRejectedValueOnce(new Error(`échec https://x/?apikey=${CLE}`));
    for (let i = 0; i < 3; i++) await bingWmtGetKeywordStats("x");
    const tout = JSON.stringify([...e.mock.calls, ...l.mock.calls, ...w.mock.calls]);
    expect(tout).not.toContain(CLE);
    expect(e).toHaveBeenCalled();
  });
});
