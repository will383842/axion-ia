/** P-gsc-12 : une 2e propriété (fictive) a ses adresses, ses clés et son quota, jamais ceux du site. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  gscInspecterUrlDetaille,
  gscLireSitemap,
  gscListerSitemaps,
  gscSearchAnalytics,
  gscSoumettreSitemap,
} from "@/server/content-gen/seo/gsc-client";
import { lirePropriete } from "@/server/seo-pilotage/hote/propriete";
import { tacheApparences } from "@/server/seo-pilotage/ingestion/apparences";
import { tacheHoraire } from "@/server/seo-pilotage/ingestion/horaire";
import { tacheEtalonnageMarque } from "@/server/seo-pilotage/opportunites/etalonnage-marque";
import {
  reserverInspections,
  reserverSuivi,
  type MagasinQuota,
} from "@/server/seo-pilotage/inspection/quota";
import { cleParPropriete, resoudreSiteUrl } from "../propriete";
import { adaptateurAxionIa } from "../site";

const SITE = "sc-domain:axion-ia.com";
const AUTRE = "sc-domain:exemple.test";
const ALLUME = { GSC_PROPERTY_URL: SITE, SEO_GSC_MULTIPROPRIETE_ENABLED: "true" };

let urls: string[] = [];
const faux = vi.fn(async (url: string | URL | Request) => {
  urls.push(String(url));
  const corps = String(url).includes("oauth2")
    ? { access_token: "jeton", expires_in: 3600 }
    : { rows: [] };
  return new Response(JSON.stringify(corps), { status: 200 });
}) as unknown as typeof fetch;
const periode = { startDate: "2026-12-01", endDate: "2026-12-02", dimensions: ["date" as const] };

beforeEach(() => {
  urls = [];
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

describe("résolution de la propriété", () => {
  it("sans demande, ou la propriété actuelle : la variable d'environnement", () => {
    expect(resoudreSiteUrl(undefined, { GSC_PROPERTY_URL: SITE })).toBe(SITE);
    expect(resoudreSiteUrl(SITE, { GSC_PROPERTY_URL: SITE })).toBe(SITE);
    expect(resoudreSiteUrl(undefined, {})).toBeNull();
  });

  it("autre propriété : refusée éteint, sans repli sur la propriété actuelle", () => {
    expect(resoudreSiteUrl(AUTRE, { GSC_PROPERTY_URL: SITE })).toBeNull();
    expect(resoudreSiteUrl(AUTRE, { ...ALLUME, SEO_GSC_MULTIPROPRIETE_ENABLED: "1" })).toBeNull();
    expect(resoudreSiteUrl(AUTRE, ALLUME)).toBe(AUTRE);
    expect(resoudreSiteUrl("", ALLUME)).toBeNull();
    expect(resoudreSiteUrl("exemple.test", ALLUME)).toBeNull();
  });

  it("clés : inchangées pour l'actuelle, suffixées pour une autre", () => {
    const env = { GSC_PROPERTY_URL: SITE };
    expect(cleParPropriete("gsc:horaire", undefined, env)).toBe("gsc:horaire");
    expect(cleParPropriete("gsc:horaire", SITE, env)).toBe("gsc:horaire");
    expect(cleParPropriete("gsc:horaire", AUTRE, env)).toBe(`gsc:horaire:${AUTRE}`);
  });
});

describe("client Search Console", () => {
  it("éteint : aucun appel, état indisponible", async () => {
    const r = await gscSearchAnalytics(periode, { propriete: AUTRE });
    expect(r.etat).toBe("identifiants_absents");
    expect((await gscListerSitemaps({ propriete: AUTRE })).etat).toBe("identifiants_absents");
    expect(urls).toEqual([]);
  });

  it("allumé : la propriété demandée est appelée", async () => {
    vi.stubEnv("SEO_GSC_MULTIPROPRIETE_ENABLED", "true");
    await gscSearchAnalytics(periode, { propriete: AUTRE });
    await gscListerSitemaps({ propriete: AUTRE });
    expect(urls.filter((u) => u.includes("/sites/")).every((u) => u.includes("exemple.test"))).toBe(
      true,
    );
    expect(urls.filter((u) => u.includes("/sites/"))).toHaveLength(2);
  });

  it("droit d'accès : lu pour la propriété demandée", async () => {
    const f = vi.fn(
      async (url: string | URL | Request) =>
        new Response(
          JSON.stringify(
            String(url).includes("oauth2")
              ? { access_token: "j" }
              : { siteEntry: [{ siteUrl: AUTRE, permissionLevel: "siteOwner" }] },
          ),
        ),
    ) as unknown as typeof fetch;
    const env = {
      ...ALLUME,
      GSC_OAUTH_CLIENT_ID: "a",
      GSC_OAUTH_CLIENT_SECRET: "b",
      GSC_OAUTH_REFRESH_TOKEN: "c",
    };
    expect((await lirePropriete({ env, fetchImpl: f, propriete: AUTRE })).etat).toBe("ok");
    expect((await lirePropriete({ env, fetchImpl: f })).etat).toBe("ecart");
  });
});

describe("stockage et quota séparés", () => {
  it("les tâches écrivent sous des clés suffixées et n'archivent rien dans les tables", async () => {
    const upsert = vi.fn(async (_: { where: { key: string } }) => ({}));
    const createMany = vi.fn();
    const findMany = vi.fn();
    const prisma = {
      contentGenConfig: { upsert },
      gscApparenceJour: { createMany },
      gscPageRequeteJour: { findMany },
    } as never;
    const recherche = vi.fn(async (p: { dimensions: readonly string[] }) => ({
      etat: "ok" as const,
      rows: p.dimensions.includes("brandedClassification")
        ? [{ keys: ["2026-12-01", "BRANDED"], clicks: 1, impressions: 2, ctr: 0.5, position: 1 }]
        : p.dimensions.includes("hour")
          ? // Un relevé horaire vide n'est pas écrit (P-gsc-4) : il faut une heure.
            [
              {
                keys: ["2026-12-01T10:00:00-08:00"],
                clicks: 1,
                impressions: 2,
                ctr: 0.5,
                position: 1,
              },
            ]
          : [],
      complet: true,
    }));
    const env = {
      ...ALLUME,
      GSC_APPARENCES_ENABLED: "true",
      GSC_APPARENCES_ARCHIVE_ENABLED: "true",
      GSC_HORAIRE_ENABLED: "true",
      GSC_MARQUE_OFFICIELLE_ENABLED: "true",
    };
    const deps = { prisma, recherche, env, propriete: AUTRE };
    await tacheApparences(deps);
    await tacheHoraire(deps);
    await tacheEtalonnageMarque(deps);
    expect(upsert.mock.calls.map((c) => c[0].where.key)).toEqual([
      `gsc:apparences:${AUTRE}`,
      `gsc:horaire:${AUTRE}`,
      `gsc:marque:etalonnage:${AUTRE}`,
    ]);
    expect(createMany).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
    for (const c of recherche.mock.calls as unknown as Array<[unknown, { propriete?: string }]>) {
      expect(c[1]?.propriete).toBe(AUTRE);
    }
  });

  it("éteint : une tâche sur une autre propriété saute sans rien écrire", async () => {
    const upsert = vi.fn();
    const recherche = vi.fn();
    const r = await tacheHoraire({
      prisma: { contentGenConfig: { upsert } } as never,
      recherche,
      env: { GSC_PROPERTY_URL: SITE, GSC_HORAIRE_ENABLED: "true" },
      propriete: AUTRE,
    });
    expect(r).toEqual({ issue: "saute", motif: "propriete_non_autorisee" });
    expect(recherche).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("deux compteurs de quota ; une autre propriété n'additionne pas l'ancienne clé du site", async () => {
    const reserver = vi.fn(async () => 1);
    const magasin = { reserver } as unknown as MagasinQuota;
    const quand = new Date("2026-12-23T20:00:00Z");
    await reserverInspections(magasin, "manuel", 1, quand, { propriete: AUTRE });
    expect(reserver).toHaveBeenCalledWith(
      `gsc:inspection:quota:${AUTRE}:2026-12-23`,
      "manuel",
      1,
      200,
      1800,
      undefined,
    );
  });
});

describe("quota de la propriété actuelle", () => {
  it("demandée par son adresse, elle garde son compteur unique", async () => {
    const reserver = vi.fn(async () => 1);
    const magasin = { reserver } as unknown as MagasinQuota;
    const quand = new Date("2026-12-23T20:00:00Z");
    await reserverInspections(magasin, "manuel", 1, quand, { propriete: SITE });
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

describe("AdaptateurSite Axion-IA.com : enveloppe l'existant", () => {
  it("familles, API Indexing, marque, propriétés", () => {
    expect(adaptateurAxionIa.proprietes({ GSC_PROPERTY_URL: SITE })).toEqual([SITE]);
    expect(adaptateurAxionIa.proprietes({})).toEqual([]);
    expect(adaptateurAxionIa.urlsIndexingApi("https://axion-ia.com/fr/carrieres/x")).toBe(true);
    expect(adaptateurAxionIa.urlsIndexingApi("https://axion-ia.com/fr/blog/x")).toBe(false);
    expect(adaptateurAxionIa.marque).toContain("axion");
    const ctx = { cheminsDuPlan: new Set(["/fr"]), routesIndexables: new Set<string>() };
    expect(adaptateurAxionIa.familles("https://axion-ia.com/fr", ctx)?.famille).toBeTruthy();
    expect(adaptateurAxionIa.familles("https://ailleurs.test/x", ctx)).toBeNull();
  });
});

describe("B1 : un domaine `sc-domain` ne tient pas compte de la casse", () => {
  const CASSE = "SC-Domain:Axion-IA.com";

  it("la propriété du site reste l'actuelle, quelle que soit la casse (demande ou variable)", () => {
    for (const env of [{ GSC_PROPERTY_URL: SITE }, { GSC_PROPERTY_URL: CASSE }]) {
      expect(resoudreSiteUrl(CASSE, env)).toBe(SITE);
      expect(resoudreSiteUrl(SITE, env)).toBe(SITE);
      expect(cleParPropriete("gsc:horaire", CASSE, env)).toBe("gsc:horaire");
    }
  });

  it("une autre propriété est normalisée : une seule clé", () => {
    expect(resoudreSiteUrl("sc-domain:Exemple.TEST", ALLUME)).toBe(AUTRE);
    expect(cleParPropriete("k", "SC-DOMAIN:Exemple.test", ALLUME)).toBe(`k:${AUTRE}`);
  });

  it("une adresse avec chemin garde sa casse", () => {
    const url = "https://exemple.test/Blog/";
    expect(resoudreSiteUrl(url, ALLUME)).toBe(url);
  });

  it("quota : le site garde son compteur, l'autre propriété a une seule clé", async () => {
    const reserver = vi.fn(async (..._a: unknown[]) => 1);
    const magasin = { reserver } as unknown as MagasinQuota;
    const quand = new Date("2026-12-23T20:00:00Z");
    await reserverInspections(magasin, "manuel", 1, quand, { propriete: CASSE });
    await reserverInspections(magasin, "manuel", 1, quand, { propriete: "sc-domain:Exemple.test" });
    expect(reserver.mock.calls.map((c) => c[0])).toEqual([
      "gsc:inspection:quota:axion-ia.com:2026-12-23",
      `gsc:inspection:quota:${AUTRE}:2026-12-23`,
    ]);
  });
});

describe("B4 : le quota lit l'environnement qu'on lui donne", () => {
  it("la propriété du site est celle de l'environnement injecté", async () => {
    const reserver = vi.fn(async (..._a: unknown[]) => 1);
    const magasin = { reserver } as unknown as MagasinQuota;
    const quand = new Date("2026-12-23T20:00:00Z");
    const env = { GSC_PROPERTY_URL: AUTRE };
    await reserverInspections(magasin, "manuel", 1, quand, { propriete: AUTRE, env });
    await reserverSuivi(magasin, 1, 10, quand, AUTRE, env);
    for (const c of reserver.mock.calls)
      expect(c[0]).toBe("gsc:inspection:quota:axion-ia.com:2026-12-23");
    expect(reserver).toHaveBeenCalledTimes(2);
  });
});

describe("B5 : inspection, soumission et lecture d'un plan du site", () => {
  const PLAN = "https://exemple.test/sitemap.xml";
  const appels = () => [
    () => gscInspecterUrlDetaille(PLAN, { propriete: AUTRE }),
    () => gscSoumettreSitemap(PLAN, { propriete: AUTRE }),
    () => gscLireSitemap(PLAN, { propriete: AUTRE }),
  ];

  it("éteint : aucun appel, jamais de repli sur la propriété du site", async () => {
    for (const appel of appels()) expect((await appel()).etat).toBe("identifiants_absents");
    expect(urls).toEqual([]);
  });

  it("allumé : chaque appel vise la propriété demandée", async () => {
    vi.stubEnv("SEO_GSC_MULTIPROPRIETE_ENABLED", "true");
    const corps: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        urls.push(String(url));
        corps.push(String(init?.body ?? ""));
        return new Response(
          JSON.stringify(
            String(url).includes("oauth2") ? { access_token: "j", expires_in: 3600 } : {},
          ),
        );
      }),
    );
    for (const appel of appels()) await appel();
    const api = urls.filter((u) => !u.includes("oauth2"));
    expect(api).toHaveLength(3);
    expect(corps.join("")).toContain(`"siteUrl":"${AUTRE}"`);
    for (const u of api.slice(1))
      expect(u).toContain(`/sites/${encodeURIComponent(AUTRE)}/sitemaps/`);
  });
});
