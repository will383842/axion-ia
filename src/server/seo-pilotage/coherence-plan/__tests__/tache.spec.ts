import { describe, expect, it, vi } from "vitest";
import { CLE_CONFIG_COHERENCE, coherencePlanActif, tacheCoherencePlan } from "..";

const BASE = "https://axion-ia.com";
const ENV = { SEO_COHERENCE_PLAN_ENABLED: "true" };
const MAINTENANT = new Date("2026-12-08T03:00:00Z");

const page = (canon: string, extra = "") =>
  `<html><head><link rel="canonical" href="${canon}">${extra}</head><body><a href="/fr/lien-casse">c</a><a href="/fr/lien-redirige">r</a></body></html>`;

function reponses(
  table: Record<string, { status: number; body?: string; headers?: Record<string, string> }>,
) {
  const appels: string[] = [];
  const fetchImpl = vi.fn(async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    appels.push(`${init?.method ?? "GET"} ${u}`);
    const r = table[u];
    if (!r) return new Response("", { status: 404 });
    return new Response(r.body ?? "", {
      status: r.status,
      headers: { "content-type": "text/html", ...(r.headers ?? {}) },
    });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, appels };
}

interface EtatLu {
  leJour: string;
  termine: boolean;
  curseur: number;
  total: number;
  ok: number;
  parMotif: Record<string, number>;
  ecarts: unknown[];
  historique: unknown[];
}

function prismaMemoire(initial?: unknown) {
  let valeur: unknown = initial;
  return {
    prisma: {
      contentGenConfig: {
        findUnique: vi.fn(async () => (valeur === undefined ? null : { value: valeur })),
        upsert: vi.fn(async (a: { update: { value: unknown } }) => {
          valeur = a.update.value;
          return {};
        }),
      },
    } as never,
    lire: () => valeur as EtatLu,
  };
}

const PLAN = {
  [`${BASE}/sitemap-index.xml`]: {
    status: 200,
    body: `<sitemapindex><sitemap><loc>${BASE}/sitemap/pages.xml</loc></sitemap></sitemapindex>`,
  },
  [`${BASE}/sitemap/pages.xml`]: {
    status: 200,
    body: ["ok", "noindex", "redir", "canon", "interdite"]
      .map((n) => `<url><loc>${BASE}/fr/${n}</loc></url>`)
      .join(""),
  },
  [`${BASE}/robots.txt`]: { status: 200, body: "User-agent: *\nDisallow: /fr/interdite\n" },
  [`${BASE}/fr/ok`]: { status: 200, body: page(`${BASE}/fr/ok`) },
  [`${BASE}/fr/noindex`]: {
    status: 200,
    body: page(`${BASE}/fr/noindex`),
    headers: { "x-robots-tag": "noindex" },
  },
  [`${BASE}/fr/redir`]: { status: 308, headers: { location: "/fr/ok" } },
  [`${BASE}/fr/canon`]: { status: 200, body: page(`${BASE}/fr/ailleurs`) },
  [`${BASE}/fr/interdite`]: { status: 200, body: page(`${BASE}/fr/interdite`) },
  [`${BASE}/fr/lien-casse`]: { status: 404 },
  [`${BASE}/fr/lien-redirige`]: { status: 301, headers: { location: "/fr/ok" } },
};

describe("V2-1 contrôle de cohérence du plan", () => {
  it("éteint par défaut : saute sans aucune lecture ni appel réseau", async () => {
    const m = prismaMemoire();
    const { fetchImpl } = reponses(PLAN);
    const r = await tacheCoherencePlan({ prisma: m.prisma, fetchImpl, env: {} });
    expect(r).toEqual({ issue: "saute", motif: "eteint" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(
      (m.prisma as unknown as { contentGenConfig: Record<string, unknown> }).contentGenConfig
        .findUnique,
    ).not.toHaveBeenCalled();
    expect(coherencePlanActif({ SEO_COHERENCE_PLAN_ENABLED: "1" })).toBe(false);
  });

  it("contrôle les 5 URL, classe chaque écart, compte les liens, stocke et alerte une fois", async () => {
    const m = prismaMemoire();
    const { fetchImpl } = reponses(PLAN);
    const alerter = vi.fn().mockResolvedValue(true);
    const r = await tacheCoherencePlan({
      prisma: m.prisma,
      fetchImpl,
      env: ENV,
      base: BASE,
      alerter,
      maintenant: () => MAINTENANT,
      pause: async () => {},
    });
    expect(r).toMatchObject({ issue: "fait", controlees: 5, termine: true });
    const etat = m.lire();
    expect(etat).toMatchObject({ leJour: "2026-12-08", termine: true, total: 5, ok: 1 });
    expect(etat.parMotif).toMatchObject({
      noindex_entete: 1,
      redirection: 1,
      canonique_differente: 1,
      bloquee_robots: 1,
      lien_casse: 1,
      lien_redirige: 1,
    });
    expect(etat.ecarts.length).toBe(6);
    expect(etat.historique).toHaveLength(1);
    expect(alerter).toHaveBeenCalledTimes(1);
    expect(alerter.mock.calls[0]![0].titre).toContain("nouvelle(s) incohérence(s)");
    expect(CLE_CONFIG_COHERENCE).toBe("seo:coherence-plan");
  });

  it("le lendemain, mêmes écarts : aucune nouvelle alerte ; un nouvel écart : alerte", async () => {
    const m = prismaMemoire();
    const alerter = vi.fn().mockResolvedValue(true);
    const commun = {
      prisma: m.prisma,
      env: ENV,
      base: BASE,
      alerter,
      pause: async () => {},
    };
    await tacheCoherencePlan({
      ...commun,
      fetchImpl: reponses(PLAN).fetchImpl,
      maintenant: () => MAINTENANT,
    });
    alerter.mockClear();
    const demain = () => new Date("2026-12-09T03:00:00Z");
    await tacheCoherencePlan({
      ...commun,
      fetchImpl: reponses(PLAN).fetchImpl,
      maintenant: demain,
    });
    expect(alerter).not.toHaveBeenCalled();
    const aggrave = { ...PLAN, [`${BASE}/fr/ok`]: { status: 500 } };
    const apresDemain = () => new Date("2026-12-10T03:00:00Z");
    await tacheCoherencePlan({
      ...commun,
      fetchImpl: reponses(aggrave).fetchImpl,
      maintenant: apresDemain,
    });
    expect(alerter).toHaveBeenCalledTimes(1);
    expect(m.lire().historique).toHaveLength(3);
  });

  it("jour terminé : les passages suivants sautent « deja_fait »", async () => {
    const m = prismaMemoire();
    const deps = {
      prisma: m.prisma,
      env: ENV,
      base: BASE,
      maintenant: () => MAINTENANT,
      pause: async () => {},
    };
    await tacheCoherencePlan({ ...deps, fetchImpl: reponses(PLAN).fetchImpl });
    const r = await tacheCoherencePlan({ ...deps, fetchImpl: reponses(PLAN).fetchImpl });
    expect(r).toEqual({ issue: "saute", motif: "deja_fait" });
  });

  it("budget épuisé : s'arrête, garde le curseur, reprend au passage suivant", async () => {
    const m = prismaMemoire();
    let t = MAINTENANT.getTime();
    const horloge = () => new Date((t += 60_000));
    const { fetchImpl } = reponses(PLAN);
    const r1 = await tacheCoherencePlan({
      prisma: m.prisma,
      env: ENV,
      base: BASE,
      fetchImpl,
      maintenant: horloge,
      pause: async () => {},
      budgetMs: 300_000,
      concurrence: 1,
    });
    expect(r1.issue === "fait" && r1.termine).toBe(false);
    const curseur = m.lire().curseur;
    expect(curseur).toBeGreaterThan(0);
    expect(curseur).toBeLessThan(5);
    const r2 = await tacheCoherencePlan({
      prisma: m.prisma,
      env: ENV,
      base: BASE,
      fetchImpl,
      maintenant: () => new Date(MAINTENANT.getTime() + 3_600_000),
      pause: async () => {},
      concurrence: 1,
    });
    expect(r2.issue === "fait" && r2.termine).toBe(true);
    expect(m.lire().total).toBe(5);
  });

  it("budget des URL épuisé : les liens internes gardent leur part et sont quand même contrôlés", async () => {
    const m = prismaMemoire();
    let t = MAINTENANT.getTime();
    const { fetchImpl: brut, appels } = reponses(PLAN);
    // Dès que la première page du plan est lue, 90 % du budget est consommé (URL : 80 %, liens : jusqu'à 100 %).
    const fetchImpl = (async (u: string | URL, init?: RequestInit) => {
      const r = await brut(u, init);
      if (String(u) === `${BASE}/fr/ok` && (init?.method ?? "GET") === "GET") t += 90_000;
      return r;
    }) as unknown as typeof fetch;
    const r = await tacheCoherencePlan({
      prisma: m.prisma,
      env: ENV,
      base: BASE,
      fetchImpl,
      maintenant: () => new Date(t),
      pause: async () => {},
      budgetMs: 100_000,
      concurrence: 1,
    });
    expect(r.issue === "fait" && r.termine).toBe(false);
    expect(appels.filter((a) => a.startsWith("HEAD "))).toHaveLength(2);
    expect(m.lire()).toMatchObject({ curseur: 1, liens: { verifies: 2, casses: 1, rediriges: 1 } });
  });

  it("contrôle de la veille jamais terminé : alerte « incomplet » une fois, trace dans l'historique", async () => {
    const m = prismaMemoire({
      leJour: "2026-12-07",
      termine: false,
      curseur: 2,
      total: 5,
      ok: 1,
      ecarts: [],
      historique: [],
    });
    const alerter = vi.fn().mockResolvedValue(true);
    await tacheCoherencePlan({
      prisma: m.prisma,
      env: ENV,
      base: BASE,
      alerter,
      fetchImpl: reponses(PLAN).fetchImpl,
      maintenant: () => MAINTENANT,
      pause: async () => {},
    });
    const titres = alerter.mock.calls.map((c) => c[0].titre as string);
    expect(titres.some((x) => x.includes("incomplet"))).toBe(true);
    expect(m.lire().historique).toEqual(
      expect.arrayContaining([expect.objectContaining({ leJour: "2026-12-07", incomplet: true })]),
    );
  });

  it("débit borné : jamais plus de 2 requêtes simultanées", async () => {
    let enCours = 0;
    let max = 0;
    const lent = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (!u.includes("/fr/")) {
        const r = (PLAN as Record<string, { status: number; body?: string }>)[u];
        return new Response(r?.body ?? "", { status: r?.status ?? 404 });
      }
      enCours += 1;
      max = Math.max(max, enCours);
      await new Promise((r) => setTimeout(r, 5));
      enCours -= 1;
      return new Response(page(u), { status: 200, headers: { "content-type": "text/html" } });
    }) as unknown as typeof fetch;
    const m = prismaMemoire();
    await tacheCoherencePlan({
      prisma: m.prisma,
      env: ENV,
      base: BASE,
      fetchImpl: lent,
      maintenant: () => MAINTENANT,
      pause: async () => {},
    });
    expect(max).toBeLessThanOrEqual(2);
  });

  it("plan illisible : saute sans rien écrire", async () => {
    const m = prismaMemoire();
    const { fetchImpl } = reponses({});
    const r = await tacheCoherencePlan({
      prisma: m.prisma,
      env: ENV,
      base: BASE,
      fetchImpl,
      pause: async () => {},
    });
    expect(r).toEqual({ issue: "saute", motif: "plan_illisible" });
    expect(
      (m.prisma as unknown as { contentGenConfig: Record<string, unknown> }).contentGenConfig
        .upsert,
    ).not.toHaveBeenCalled();
  });
});

describe("P-sitemap-6 : canonique d'une page du plan vers une adresse non 200", () => {
  const plan = {
    ...PLAN,
    [`${BASE}/sitemap/pages.xml`]: {
      status: 200,
      body: `<url><loc>${BASE}/fr/canon</loc></url><url><loc>${BASE}/fr/autre</loc></url>`,
    },
    [`${BASE}/fr/autre`]: { status: 200, body: page(`${BASE}/fr/ok`) },
  };
  const lancer = async (env: Record<string, string>) => {
    const m = prismaMemoire();
    const { fetchImpl, appels } = reponses(plan);
    await tacheCoherencePlan({
      prisma: m.prisma,
      fetchImpl,
      env,
      base: BASE,
      maintenant: () => MAINTENANT,
      pause: async () => {},
    });
    return { motifs: m.lire().parMotif, appels };
  };

  it("allumé : la cible en 404 est nommée ; la cible en 200 reste « différente »", async () => {
    const r = await lancer({ ...ENV, SEO_ECART_PLAN_ENABLED: "true" });
    expect(r.motifs).toMatchObject({ canonique_vers_erreur: 1, canonique_differente: 1 });
  });

  it("cible en panne passagère (503 puis 200) ou en quota (429) : pas « vers erreur »", async () => {
    for (const statuts of [
      [503, 200],
      [429, 429],
    ]) {
      const m = prismaMemoire();
      const { fetchImpl } = reponses(plan);
      const restants = [...statuts];
      const avecPanne = (async (url: string, init?: RequestInit) =>
        url === `${BASE}/fr/ailleurs`
          ? new Response("", { status: restants.shift() ?? 200 })
          : fetchImpl(url, init)) as unknown as typeof fetch;
      await tacheCoherencePlan({
        prisma: m.prisma,
        fetchImpl: avecPanne,
        env: { ...ENV, SEO_ECART_PLAN_ENABLED: "true" },
        base: BASE,
        maintenant: () => MAINTENANT,
        pause: async () => {},
      });
      expect(m.lire().parMotif["canonique_vers_erreur"]).toBeUndefined();
    }
  });

  it("éteint : comportement inchangé, aucune requête de plus", async () => {
    const r = await lancer(ENV);
    expect(r.motifs["canonique_differente"]).toBe(2);
    expect(r.appels).not.toContain(`HEAD ${BASE}/fr/ailleurs`);
  });
});
