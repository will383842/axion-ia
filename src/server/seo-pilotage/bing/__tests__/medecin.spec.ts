import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  bingMedecinActif,
  CLE_MEDECIN_BING,
  EXPLORATIONS_PAR_JOUR,
  pageSaineHttp,
  PLANS_PAR_JOUR,
  tacheBingMedecin,
  type DepsMedecin,
} from "../medecin";

const S = "https://axion-ia.com";
const index = `${S}/sitemap-index.xml`;

function monde(explorees: ReadonlySet<string> = new Set()) {
  const config = new Map<string, unknown>();
  const deps = {
    prisma: {
      contentGenConfig: {
        findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
          config.has(where.key) ? { value: structuredClone(config.get(where.key)) } : null,
        ),
        upsert: vi.fn(async ({ where, update }: { where: { key: string }; update: unknown }) => {
          config.set(where.key, structuredClone((update as { value: unknown }).value));
        }),
      },
      seoMotifJour: { upsert: vi.fn(async () => ({})) },
    },
    plansDuSite: vi.fn(async () => [{ plan: "/sitemap-a.xml", urls: [`${S}/fr/a`, `${S}/fr/b`] }]),
    plansBing: vi.fn(async () => [{ url: index }, { url: `${S}/sitemap-a.xml` }]),
    infoUrl: vi.fn(async (u: string) => ({ explored: explorees.has(u) })),
    pageSaine: vi.fn(async () => true),
    quota: vi.fn(async () => ({ dailyQuota: 100, monthlyQuota: 1000 })),
    debutQuota: vi.fn(async () => null),
    fetchUrl: vi.fn(async () => "ok" as const),
    soumettrePlan: vi.fn(async () => "ok" as const),
    estTemoin: () => false,
  };
  return { deps, config };
}

const jour = (j: string) => new Date(`2027-01-${j}T08:00:00Z`);
const passer = (d: ReturnType<typeof monde>["deps"], j: string) =>
  tacheBingMedecin({ ...(d as unknown as DepsMedecin), maintenant: jour(j), site: S });

describe("médecin Bing (P-bing-6)", () => {
  beforeEach(() => vi.stubEnv("BING_MEDECIN_ENABLED", "true"));
  afterEach(() => vi.unstubAllEnvs());

  it("éteint par défaut : aucune lecture, aucun envoi", async () => {
    expect(bingMedecinActif({})).toBe(false);
    vi.stubEnv("BING_MEDECIN_ENABLED", "1");
    const { deps } = monde();
    await passer(deps, "04");
    expect(deps.plansDuSite).not.toHaveBeenCalled();
    expect(deps.fetchUrl).not.toHaveBeenCalled();
  });

  it("page inconnue : détectée à J, FetchUrl à J+1, une seule fois", async () => {
    const { deps } = monde(new Set([`${S}/fr/a`]));
    await passer(deps, "04");
    expect(deps.fetchUrl).not.toHaveBeenCalled();
    await passer(deps, "04");
    expect(deps.fetchUrl).not.toHaveBeenCalled();
    await passer(deps, "05");
    expect(deps.fetchUrl.mock.calls).toEqual([[`${S}/fr/b`]]);
    await passer(deps, "06");
    await passer(deps, "07");
    expect(deps.fetchUrl).toHaveBeenCalledTimes(1);
  });

  it("page qui ne répond pas 200 ou en noindex : rien n'est demandé", async () => {
    const { deps } = monde();
    deps.pageSaine.mockResolvedValue(false);
    await passer(deps, "04");
    await passer(deps, "05");
    expect(deps.fetchUrl).not.toHaveBeenCalled();
  });

  it("quota illisible ou épuisé : rien n'est envoyé", async () => {
    for (const q of [
      null,
      { dailyQuota: 0, monthlyQuota: 0 },
      // Réponse de forme inattendue : quota du jour non lu.
      { dailyQuota: null, monthlyQuota: null },
    ]) {
      const { deps } = monde();
      deps.quota.mockResolvedValue(q as never);
      await passer(deps, "04");
      await passer(deps, "05");
      expect(deps.fetchUrl).not.toHaveBeenCalled();
    }
  });

  it("contrôle avant FetchUrl : 200 direct, sans redirection suivie ni noindex", async () => {
    const page = (corps: string, init: ResponseInit = {}) =>
      vi.fn(async () => new Response(corps, { status: 200, ...init }));
    expect(await pageSaineHttp(page("<html></html>") as never, `${S}/fr/a`)).toBe(true);
    for (const f of [
      page('<meta name="robots" content="noindex, follow">'),
      page('<meta content="noindex" name="robots">'),
      page("", { headers: { "x-robots-tag": "noindex" } }),
      page("", { status: 404 }),
    ]) {
      expect(await pageSaineHttp(f as never, `${S}/fr/a`)).toBe(false);
    }
    const f = page("", { status: 301 });
    expect(await pageSaineHttp(f as never, `${S}/fr/a`)).toBe(false);
    expect(f).toHaveBeenCalledWith(`${S}/fr/a`, expect.objectContaining({ redirect: "manual" }));
  });

  it("refus franc de Bing : retenté le lendemain ; issue inconnue : jamais renvoyé", async () => {
    for (const [issue, appels] of [
      ["refus", 2],
      ["inconnu", 1],
    ] as const) {
      const { deps } = monde(new Set([`${S}/fr/a`]));
      deps.fetchUrl.mockResolvedValue(issue as never);
      await passer(deps, "04");
      await passer(deps, "05");
      await passer(deps, "06");
      expect(deps.fetchUrl).toHaveBeenCalledTimes(appels);
    }
  });

  it("sous-plan absent de GetFeeds : SubmitFeed une fois ; liste illisible : rien", async () => {
    const { deps, config } = monde();
    deps.plansBing.mockResolvedValue([{ url: index }]);
    await passer(deps, "04");
    await passer(deps, "05");
    expect(deps.soumettrePlan.mock.calls).toEqual([[`${S}/sitemap-a.xml`]]);
    expect(config.has(CLE_MEDECIN_BING)).toBe(true);
    const autre = monde();
    autre.deps.plansBing.mockResolvedValue(null as never);
    await passer(autre.deps, "04");
    expect(autre.deps.soumettrePlan).not.toHaveBeenCalled();
  });

  it("plafonds par JOUR : un relevé rejoué le même jour ne les dépasse pas", async () => {
    const { deps } = monde();
    const n = (k: number) => Array.from({ length: k }, (_, i) => i);
    deps.plansDuSite.mockResolvedValue(
      n(8).map((p) => ({
        plan: `/sitemap-${p}.xml`,
        urls: p === 0 ? n(18).map((i) => `${S}/fr/p${i}`) : [],
      })),
    );
    deps.plansBing.mockResolvedValue([{ url: index }]);
    await passer(deps, "04");
    await passer(deps, "04");
    expect(deps.soumettrePlan).toHaveBeenCalledTimes(PLANS_PAR_JOUR);
    await passer(deps, "05");
    await passer(deps, "05");
    expect(deps.fetchUrl).toHaveBeenCalledTimes(EXPLORATIONS_PAR_JOUR);
    await passer(deps, "06");
    expect(deps.fetchUrl).toHaveBeenCalledTimes(18);
  });
});
