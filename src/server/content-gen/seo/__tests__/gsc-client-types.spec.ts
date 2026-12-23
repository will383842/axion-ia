/**
 * Lot 24 : type de recherche paramétrable et liste des propriétés (lecture seule).
 * Aucun réseau : `fetch` est injecté.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIG_ENV = { ...process.env };
beforeEach(() => {
  vi.resetModules();
  process.env = { ...ORIG_ENV };
  process.env["GSC_PROPERTY_URL"] = "sc-domain:exemple.test";
  process.env["GSC_OAUTH_CLIENT_ID"] = "id-factice";
  process.env["GSC_OAUTH_CLIENT_SECRET"] = "secret-factice";
  process.env["GSC_OAUTH_REFRESH_TOKEN"] = "refresh-factice";
});
afterEach(() => {
  process.env = ORIG_ENV;
});

const rep = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  json: async () => body,
  text: async () => JSON.stringify(body),
});
const JETON = rep(200, { access_token: "AT", expires_in: 3600 });

describe("TYPES_RECHERCHE", () => {
  it("vaut exactement web,image,video,discover,googleNews,webMultimodal,news", async () => {
    const { TYPES_RECHERCHE } = await import("../gsc-client");
    expect(TYPES_RECHERCHE.join(",")).toBe(
      "web,image,video,discover,googleNews,webMultimodal,news",
    );
  });
});

describe("gscSearchAnalytics : type", () => {
  it("envoie « web » par défaut", async () => {
    const { gscSearchAnalytics } = await import("../gsc-client");
    const f = vi
      .fn()
      .mockResolvedValueOnce(JETON)
      .mockResolvedValueOnce(rep(200, { rows: [] }));
    await gscSearchAnalytics(
      { startDate: "2026-11-01", endDate: "2026-11-01", dimensions: ["date"] },
      { fetchImpl: f as unknown as typeof fetch },
    );
    expect(JSON.parse(f.mock.calls[1]![1].body).type).toBe("web");
  });

  it.each(["image", "video", "discover", "googleNews", "webMultimodal"] as const)(
    "envoie « %s »",
    async (type) => {
      const { gscSearchAnalytics } = await import("../gsc-client");
      const f = vi
        .fn()
        .mockResolvedValueOnce(JETON)
        .mockResolvedValueOnce(rep(200, { rows: [] }));
      await gscSearchAnalytics(
        { startDate: "2026-11-01", endDate: "2026-11-01", dimensions: ["date", "page"], type },
        { fetchImpl: f as unknown as typeof fetch },
      );
      expect(JSON.parse(f.mock.calls[1]![1].body).type).toBe(type);
    },
  );

  it("refuse un type inconnu sans appel réseau", async () => {
    const { gscSearchAnalytics } = await import("../gsc-client");
    const f = vi.fn();
    const r = await gscSearchAnalytics(
      {
        startDate: "2026-11-01",
        endDate: "2026-11-01",
        dimensions: ["date"],
        type: "autre" as never,
      },
      { fetchImpl: f as unknown as typeof fetch },
    );
    expect(r.etat).toBe("erreur");
    expect(f).not.toHaveBeenCalled();
  });
});

describe("gscListerProprietes", () => {
  it("lit GET sites, sans écrire, et ne garde que url et niveau", async () => {
    const { gscListerProprietes } = await import("../gsc-client");
    const f = vi
      .fn()
      .mockResolvedValueOnce(JETON)
      .mockResolvedValueOnce(
        rep(200, {
          siteEntry: [
            { siteUrl: "sc-domain:exemple.test", permissionLevel: "siteOwner", autre: "x" },
            { siteUrl: 3 },
          ],
        }),
      );
    const r = await gscListerProprietes({ fetchImpl: f as unknown as typeof fetch });
    expect(r).toEqual({
      etat: "ok",
      proprietes: [{ url: "sc-domain:exemple.test", niveau: "siteOwner" }],
    });
    const appel = f.mock.calls[1]!;
    expect(String(appel[0])).toMatch(/\/sites$/);
    expect(appel[1]?.method ?? "GET").toBe("GET");
  });

  it("identifiants absents → état, jamais une liste vide", async () => {
    delete process.env["GSC_OAUTH_REFRESH_TOKEN"];
    const { gscListerProprietes } = await import("../gsc-client");
    expect(await gscListerProprietes({ fetchImpl: vi.fn() as never })).toEqual({
      etat: "identifiants_absents",
    });
  });
});
