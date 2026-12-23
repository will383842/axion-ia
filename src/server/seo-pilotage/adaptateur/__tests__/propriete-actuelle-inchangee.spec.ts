/**
 * P-gsc-12 : épingle le comportement de la propriété ACTUELLE. Écrit AVANT la refonte
 * multipropriété : adresses appelées, clés de stockage, clés de quota. Aucune ne doit bouger.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  gscInspecterUrlDetaille,
  gscInspectUrl,
  gscListerSitemaps,
  gscPageMetricsForUrl,
  gscSearchAnalytics,
  gscSoumettreSitemap,
  gscTopKeywordsForUrl,
} from "@/server/content-gen/seo/gsc-client";
import { CLE_APPARENCES, tacheApparences } from "@/server/seo-pilotage/ingestion/apparences";
import { CLE_HORAIRE, tacheHoraire } from "@/server/seo-pilotage/ingestion/horaire";
import {
  CLE_ETALONNAGE_MARQUE,
  tacheEtalonnageMarque,
} from "@/server/seo-pilotage/opportunites/etalonnage-marque";
import { reserverInspections, type MagasinQuota } from "@/server/seo-pilotage/inspection/quota";

const SITE = "sc-domain:axion-ia.com";
const SITE_ENC = "sc-domain%3Aaxion-ia.com";
const V3 = "https://www.googleapis.com/webmasters/v3/sites/";

let appels: Array<{ url: string; corps: string }> = [];
const faux = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
  appels.push({ url: String(url), corps: typeof init?.body === "string" ? init.body : "" });
  const corps = String(url).includes("oauth2")
    ? { access_token: "jeton", expires_in: 3600 }
    : { rows: [], inspectionResult: {} };
  return new Response(JSON.stringify(corps), { status: 200 });
}) as unknown as typeof fetch;

const api = () => appels.filter((a) => !a.url.includes("oauth2"));

beforeEach(() => {
  appels = [];
  vi.stubGlobal("fetch", faux);
  vi.stubEnv("GSC_PROPERTY_URL", SITE);
  vi.stubEnv("GSC_OAUTH_CLIENT_ID", "a");
  vi.stubEnv("GSC_OAUTH_CLIENT_SECRET", "b");
  vi.stubEnv("GSC_OAUTH_REFRESH_TOKEN", "c");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("propriété actuelle : adresses appelées", () => {
  const recherche = `${V3}${SITE_ENC}/searchAnalytics/query`;

  it("Search Analytics (les trois lectures)", async () => {
    await gscSearchAnalytics({
      startDate: "2026-12-01",
      endDate: "2026-12-02",
      dimensions: ["date"],
    });
    await gscTopKeywordsForUrl("https://axion-ia.com/fr");
    await gscPageMetricsForUrl("https://axion-ia.com/fr");
    expect(api().map((a) => a.url)).toEqual([recherche, recherche, recherche]);
  });

  it("inspection : la propriété part dans le corps", async () => {
    await gscInspectUrl("https://axion-ia.com/fr");
    await gscInspecterUrlDetaille("https://axion-ia.com/fr");
    expect(api().map((a) => (JSON.parse(a.corps) as { siteUrl: string }).siteUrl)).toEqual([
      SITE,
      SITE,
    ]);
  });

  it("plans du site : soumission et lecture", async () => {
    await gscSoumettreSitemap("https://axion-ia.com/sitemap-blog.xml");
    await gscListerSitemaps();
    expect(api().map((a) => a.url)).toEqual([
      `${V3}${SITE_ENC}/sitemaps/https%3A%2F%2Faxion-ia.com%2Fsitemap-blog.xml`,
      `${V3}${SITE_ENC}/sitemaps`,
    ]);
  });
});

function fauxPrisma() {
  const upsert = vi.fn(async (_: { where: { key: string } }) => ({}));
  const prisma = { contentGenConfig: { upsert, findUnique: vi.fn(async () => null) } };
  return { prisma: prisma as never, cles: () => upsert.mock.calls.map((c) => c[0].where.key) };
}
const ok = vi.fn(async () => ({ etat: "ok" as const, rows: [], complet: true }));

describe("propriété actuelle : clés de stockage", () => {
  it("noms figés", () => {
    expect([CLE_APPARENCES, CLE_HORAIRE, CLE_ETALONNAGE_MARQUE]).toEqual([
      "gsc:apparences",
      "gsc:horaire",
      "gsc:marque:etalonnage",
    ]);
  });

  it("les trois tâches écrivent sous les mêmes clés, avec un seul argument à la recherche", async () => {
    ok.mockClear();
    const p = fauxPrisma();
    const env = {
      GSC_APPARENCES_ENABLED: "true",
      GSC_HORAIRE_ENABLED: "true",
      GSC_MARQUE_OFFICIELLE_ENABLED: "true",
    };
    await tacheApparences({ prisma: p.prisma, recherche: ok, env });
    // Un relevé horaire vide n'est pas écrit (P-gsc-4) : il faut une heure.
    const horaire = vi.fn(async () => ({
      etat: "ok" as const,
      rows: [{ keys: ["2026-12-01T10:00:00-08:00"], clicks: 1, impressions: 2 }],
      complet: true,
    }));
    await tacheHoraire({ prisma: p.prisma, recherche: horaire as never, env });
    await tacheEtalonnageMarque({ prisma: p.prisma, recherche: ok, env });
    expect(p.cles()).toEqual(["gsc:apparences", "gsc:horaire", "gsc:marque:etalonnage"]);
    expect(
      [...ok.mock.calls, ...horaire.mock.calls].every((c) => (c as unknown[]).length === 1),
    ).toBe(true);
  });
});

describe("propriété actuelle : quota", () => {
  it("écrit la clé de l'hôte et additionne l'ancienne clé", async () => {
    const reserver = vi.fn(async () => 1);
    const magasin = { reserver } as unknown as MagasinQuota;
    await reserverInspections(magasin, "manuel", 1, new Date("2026-12-23T20:00:00Z"));
    expect(reserver).toHaveBeenCalledWith(
      "gsc:inspection:quota:axion-ia.com:2026-12-23",
      "manuel",
      1,
      200,
      1800,
      "gsc:inspection:quota:2026-12-23",
    );
  });
});
