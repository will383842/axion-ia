import { describe, expect, it, vi } from "vitest";
import { RAISONS_HORS_INDEX } from "../../adaptateur/axion-server-site-explorer-indexability";
import { REDIRECTIONS_DOUBLONS } from "../../adaptateur/axion-lib-galerie-redirections-g9-3";
import { estEcart } from "../conformite";
import { tacheInventaireUrls, inventaireActif } from "../tache";

const BASE = "https://axion-ia.com";
const ENV = { SEO_INVENTAIRE_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" };
const MAINTENANT = new Date("2026-12-08T05:00:00Z");

interface Ligne {
  adresse: string;
  chemin: string;
  famille: string;
  etatAttendu: string;
  siteRouteId: string | null;
  vuSiteRouteLe: Date | null;
  vuPlanLe: Date | null;
  vuGscPerfLe: Date | null;
}

type Where = Record<string, unknown>;

/** Faux Prisma en mémoire : ne sait faire que les formes de requêtes de la tâche, et compte les appels. */
function fauxPrisma(opts: {
  routes?: Array<{
    id: string;
    pathRendered: string;
    isIndexable: boolean;
    noindexReason?: string | null;
  }>;
  chemins?: string[];
  tableAbsente?: boolean;
}) {
  const lignes = new Map<string, Ligne>();
  const appels = { total: 0, createMany: 0, updateMany: 0, update: 0, gscPages: [] as number[] };
  const compte = () => {
    appels.total += 1;
    if (opts.tableAbsente) throw Object.assign(new Error("absente"), { code: "P2021" });
  };
  const chemins = [...(opts.chemins ?? [])].sort();
  const prisma = {
    siteRoute: {
      findMany: vi.fn(async () => {
        appels.total += 1;
        return opts.routes ?? [];
      }),
    },
    gscPageJour: {
      // Pas de `findMany` : seul `groupBy` (SQL) est permis ; un `distinct` en mémoire casserait ce test.
      groupBy: vi.fn(async (a: { where: { chemin?: { gt: string } }; take: number }) => {
        appels.total += 1;
        const apres = a.where.chemin?.gt;
        const page = chemins.filter((c) => apres === undefined || c > apres).slice(0, a.take);
        appels.gscPages.push(page.length);
        return page.map((chemin) => ({ chemin }));
      }),
    },
    seoUrlConnue: {
      findMany: vi.fn(async () => {
        compte();
        return [...lignes.values()];
      }),
      createMany: vi.fn(async (a: { data: Array<Partial<Ligne> & { adresse: string }> }) => {
        compte();
        appels.createMany += 1;
        for (const d of a.data) {
          if (lignes.has(d.adresse)) continue;
          lignes.set(d.adresse, {
            chemin: "",
            famille: "a_classer",
            etatAttendu: "a_classer",
            siteRouteId: null,
            vuSiteRouteLe: null,
            vuPlanLe: null,
            vuGscPerfLe: null,
            ...d,
          } as Ligne);
        }
        return { count: a.data.length };
      }),
      update: vi.fn(async (a: { where: { adresse: string }; data: Partial<Ligne> }) => {
        compte();
        appels.update += 1;
        Object.assign(lignes.get(a.where.adresse)!, a.data);
        return {};
      }),
      updateMany: vi.fn(async (a: { where: Where; data: Record<string, Date> }) => {
        compte();
        appels.updateMany += 1;
        const dansLot = (a.where["adresse"] as { in: string[] }).in;
        const [colonne, jour] = Object.entries(a.data)[0] as [keyof Ligne, Date];
        let n = 0;
        for (const ad of dansLot) {
          const l = lignes.get(ad);
          if (!l) continue;
          const actuel = l[colonne] as Date | null;
          if (actuel === null || actuel < jour) {
            (l[colonne] as Date) = jour;
            n += 1;
          }
        }
        return { count: n };
      }),
    },
  };
  return { prisma: prisma as never, lignes, appels };
}

function fauxReseau(plan: string[] | null, opts: { pagesEnPanne?: boolean } = {}) {
  const f = vi.fn(async (url: string | URL) => {
    const u = String(url);
    if (plan === null) return new Response("", { status: 404 });
    if (u.endsWith("/sitemap-index.xml"))
      return new Response(
        `<sitemapindex><sitemap><loc>${BASE}/sitemaps/pages.xml</loc></sitemap><sitemap><loc>${BASE}/sitemaps/images-fr.xml</loc></sitemap></sitemapindex>`,
      );
    if (u.endsWith("/sitemaps/pages.xml") && opts.pagesEnPanne)
      return new Response("", { status: 503 });
    if (u.endsWith("/sitemaps/pages.xml"))
      return new Response(
        `<urlset>${plan.map((p) => `<url><loc>${p}</loc></url>`).join("")}</urlset>`,
      );
    return new Response("", { status: 404 });
  });
  return f as unknown as typeof fetch;
}

const PLAN = [`${BASE}/fr`, `${BASE}/fr/a-propos`];

describe("tâche inventaire-urls", () => {
  it("éteinte : aucun appel Prisma ni réseau", async () => {
    const { prisma, appels } = fauxPrisma({});
    const f = fauxReseau(PLAN);
    for (const env of [
      {},
      { SEO_INVENTAIRE_ENABLED: "true" },
      { ...ENV, SEO_INVENTAIRE_ENABLED: "TRUE" },
      { SEO_INVENTAIRE_ENABLED: "1", CONTENT_PILOTAGE_SEO: "true" },
    ]) {
      expect(await tacheInventaireUrls({ prisma, env, fetchImpl: f })).toEqual({
        issue: "saute",
        motif: "eteint",
      });
    }
    expect(appels.total).toBe(0);
    expect(f).not.toHaveBeenCalled();
    expect(inventaireActif(ENV)).toBe(true);
  });

  it("base de build (stub.invalid) : aucun appel", async () => {
    const { prisma, appels } = fauxPrisma({});
    const r = await tacheInventaireUrls({
      prisma,
      env: { ...ENV, DATABASE_URL: "postgresql://stub:stub@stub.invalid:5432/stub" },
      fetchImpl: fauxReseau(PLAN),
    });
    expect(r).toEqual({ issue: "saute", motif: "build_stub" });
    expect(appels.total).toBe(0);
  });

  it("table absente : « saute : table absente », jamais une erreur", async () => {
    const { prisma } = fauxPrisma({ tableAbsente: true });
    const r = await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: fauxReseau(PLAN),
      maintenant: () => MAINTENANT,
    });
    expect(r).toEqual({ issue: "saute", motif: "table_absente" });
  });

  it("réunit les trois sources, classe, et date chaque source", async () => {
    const { prisma, lignes } = fauxPrisma({
      routes: [{ id: "r1", pathRendered: "/fr/contact", isIndexable: true }],
      chemins: ["/fr/a-propos", "/en/about", "/fr/faq/formation-ia-bois-colombes-etude-cas-x"],
    });
    const r = await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: fauxReseau(PLAN),
      maintenant: () => MAINTENANT,
    });
    expect(r).toMatchObject({
      issue: "fait",
      total: 5,
      creees: 5,
      parSource: { siteRoute: 1, plan: 2, gscPerf: 3 },
    });
    const l = (p: string) => lignes.get(`${BASE}${p}`)!;
    expect(l("/fr/contact")).toMatchObject({ famille: "siteroute_indexable", siteRouteId: "r1" });
    expect(l("/fr/a-propos")).toMatchObject({ famille: "au_plan", etatAttendu: "indexable" });
    expect(l("/en/about")).toMatchObject({ famille: "en", etatAttendu: "redirection" });
    expect(l("/fr/faq/formation-ia-bois-colombes-etude-cas-x").famille).toBe("faq_track_b");
    expect(l("/fr/a-propos").vuPlanLe?.toISOString()).toBe("2026-12-08T00:00:00.000Z");
    expect(l("/fr/a-propos").vuGscPerfLe?.toISOString()).toBe("2026-12-08T00:00:00.000Z");
    expect(l("/en/about").vuPlanLe).toBeNull();
  });

  it("page hors index exprès : la raison écrite par la découverte donne la réponse attendue, dans les deux sens", async () => {
    const R = RAISONS_HORS_INDEX;
    const cas: Array<[string, string, string, string]> = [
      // chemin, raison, code Google voulu, code Google qui reste un écart
      ["/fr/galerie/courte", R.ficheNoindex, "noindex", "indexe"],
      ["/fr/galerie/jumelle", R.canoniqueAilleurs, "canonique_ok", "indexe"],
      ["/fr/galerie/audits", R.redirigee, "redirection", "introuvable_404"],
      ["/fr/simulateur", R.fermee, "noindex", "indexe"],
      ["/fr/presse/jamais-publie", R.eteinte, "introuvable_404", "indexe"],
      ["/fr/galerie/x/telecharger", R.robots, "inconnue_google", "indexe_bloque_robots"],
      ["/maintenance", R.fermee, "noindex", "indexe"],
      ["/fr/portail/mon-espace", R.privee, "redirection", "indexe"],
      ["/fr/design", R.fermee, "robots_txt", "introuvable_404"],
    ];
    const { prisma, lignes } = fauxPrisma({
      routes: cas.map(([pathRendered, noindexReason], i) => ({
        id: `r${i}`,
        pathRendered,
        isIndexable: false,
        noindexReason,
      })),
    });
    await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: fauxReseau(PLAN),
      maintenant: () => MAINTENANT,
    });
    for (const [chemin, , voulu, contraire] of cas) {
      const l = lignes.get(`${BASE}${chemin}`)!;
      expect(estEcart(l.etatAttendu, voulu, l.famille), `${chemin} ${voulu}`).toBe(false);
      expect(estEcart(l.etatAttendu, contraire, l.famille), `${chemin} ${contraire}`).toBe(true);
    }
  });

  it("deux lignes pour un chemin, l'une à indexer : elle l'emporte ; raison inconnue : règles d'avant", async () => {
    const { prisma, lignes } = fauxPrisma({
      routes: [
        { id: "a", pathRendered: "/fr/page", isIndexable: true },
        {
          id: "b",
          pathRendered: "/fr/page",
          isIndexable: false,
          noindexReason: RAISONS_HORS_INDEX.fermee,
        },
        { id: "c", pathRendered: "/fr/autre", isIndexable: false, noindexReason: "autre raison" },
      ],
    });
    await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: fauxReseau(PLAN),
      maintenant: () => MAINTENANT,
    });
    expect(lignes.get(`${BASE}/fr/page`)!.etatAttendu).toBe("indexable");
    expect(lignes.get(`${BASE}/fr/autre`)!.etatAttendu).toBe("a_classer");
  });

  it("redirection déclarée par le site : attendue, même si la découverte dit encore la page à indexer", async () => {
    const chemins = [
      `/fr/galerie/${Object.keys(REDIRECTIONS_DOUBLONS)[0]}`,
      "/fr/blog/tag/ia",
      "/fr/interventions/par-ville/lyon",
      "/fr/formations/tarifs",
    ];
    const { prisma, lignes } = fauxPrisma({
      routes: chemins.map((pathRendered, i) => ({ id: `r${i}`, pathRendered, isIndexable: true })),
    });
    await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: fauxReseau(PLAN),
      maintenant: () => MAINTENANT,
    });
    for (const c of chemins)
      expect(lignes.get(`${BASE}${c}`), c).toMatchObject({
        famille: "page_redirigee",
        etatAttendu: "redirection",
      });
  });

  it("idempotent : deux passages le même jour = mêmes lignes, aucune écriture au second", async () => {
    const { prisma, lignes, appels } = fauxPrisma({
      routes: [{ id: "r1", pathRendered: "/fr/contact", isIndexable: true }],
      chemins: ["/fr/a-propos", "/en/about"],
    });
    const deps = {
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: fauxReseau(PLAN),
      maintenant: () => MAINTENANT,
    };
    await tacheInventaireUrls(deps);
    const avant = JSON.stringify([...lignes.values()]);
    const ecrituresAvant = appels.createMany + appels.update;
    const r2 = await tacheInventaireUrls(deps);
    expect(JSON.stringify([...lignes.values()])).toBe(avant);
    expect(r2).toMatchObject({ creees: 0, reclassees: 0 });
    expect(appels.createMany + appels.update).toBe(ecrituresAvant);
  });

  it("12 345 chemins Search Analytics : 12 345 lus, aucune troncature à 5 000", async () => {
    const chemins = Array.from(
      { length: 12_345 },
      (_, i) => `/fr/page-${String(i).padStart(5, "0")}`,
    );
    const { prisma, lignes, appels } = fauxPrisma({ chemins });
    const r = await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: fauxReseau(null),
      maintenant: () => MAINTENANT,
    });
    expect(r).toMatchObject({ issue: "fait", parSource: { gscPerf: 12_345 } });
    expect(lignes.size).toBe(12_345);
    expect(appels.gscPages).toEqual([5000, 5000, 2345]);
  });

  it("plan illisible : les nouvelles adresses restent « à classer » (rien de faux)", async () => {
    const { prisma, lignes } = fauxPrisma({ chemins: ["/fr/a-propos"] });
    await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: fauxReseau(null),
      maintenant: () => MAINTENANT,
    });
    expect(lignes.get(`${BASE}/fr/a-propos`)).toMatchObject({
      famille: "a_classer",
      etatAttendu: "a_classer",
      vuPlanLe: null,
    });
  });

  it("un sous-plan illisible : aucun reclassement et pas de date « au plan » ce soir-là", async () => {
    // Cas dangereux : une page À LA FOIS au plan et dans Search Analytics. Sous un plan lu à moitié,
    // elle perdrait « au_plan » et serait reclassée (FAQ ⇒ noindex_voulu) : c'est ce que ce test interdit.
    const { prisma, lignes } = fauxPrisma({ chemins: ["/fr/faq/x", "/fr/a-propos"] });
    const deps = { prisma, env: ENV, base: BASE, maintenant: () => MAINTENANT };
    await tacheInventaireUrls({ ...deps, fetchImpl: fauxReseau([...PLAN, `${BASE}/fr/faq/x`]) });
    expect(lignes.get(`${BASE}/fr/faq/x`)).toMatchObject({ famille: "au_plan" });
    // Seule la date GSC bouge (Search Analytics reste lu) : famille, état et date « au plan » non.
    const figee = () =>
      JSON.stringify(
        [...lignes.values()].map((l) => [l.adresse, l.famille, l.etatAttendu, l.vuPlanLe]),
      );
    const avant = figee();
    const r = await tacheInventaireUrls({
      ...deps,
      maintenant: () => new Date("2026-12-09T05:00:00Z"),
      fetchImpl: fauxReseau([...PLAN, `${BASE}/fr/faq/x`], { pagesEnPanne: true }),
    });
    expect(r).toMatchObject({ issue: "fait", reclassees: 0 });
    expect(lignes.get(`${BASE}/fr/faq/x`)?.famille).toBe("au_plan");
    expect(figee()).toBe(avant);
    // La date « vu au plan » reste celle de la veille : pas de date posée avec un plan incomplet.
    expect(lignes.get(`${BASE}/fr/faq/x`)?.vuPlanLe).toEqual(new Date("2026-12-08T00:00:00.000Z"));
  });

  it("plus de 200 sous-plans de pages : plan incomplet, aucune adresse du plan prise", async () => {
    const { prisma, lignes } = fauxPrisma({ chemins: ["/fr/a-propos"] });
    const index = `<sitemapindex>${Array.from({ length: 201 }, (_, i) => `<sitemap><loc>${BASE}/sitemaps/p${i}.xml</loc></sitemap>`).join("")}</sitemapindex>`;
    const f = vi.fn(async (url: string | URL) =>
      String(url).endsWith("/sitemap-index.xml")
        ? new Response(index)
        : new Response(`<urlset><url><loc>${BASE}/fr/a-propos</loc></url></urlset>`),
    ) as unknown as typeof fetch;
    await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: f,
      maintenant: () => MAINTENANT,
    });
    expect(lignes.get(`${BASE}/fr/a-propos`)).toMatchObject({
      famille: "a_classer",
      vuPlanLe: null,
    });
  });

  it("jusqu'à 200 sous-plans de pages sont lus (plafond aligné sur V2-1)", async () => {
    const { prisma } = fauxPrisma({});
    const index = `<sitemapindex>${Array.from({ length: 200 }, (_, i) => `<sitemap><loc>${BASE}/sitemaps/p${i}.xml</loc></sitemap>`).join("")}</sitemapindex>`;
    const f = vi.fn(async (url: string | URL) =>
      String(url).endsWith("/sitemap-index.xml")
        ? new Response(index)
        : new Response(`<urlset></urlset>`),
    );
    await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: f as unknown as typeof fetch,
      maintenant: () => MAINTENANT,
    });
    expect(f).toHaveBeenCalledTimes(201);
  });

  it("une règle qui change reclasse la ligne existante (unitaire)", async () => {
    const { prisma, lignes } = fauxPrisma({ chemins: ["/fr/a-propos"] });
    await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: fauxReseau(null),
      maintenant: () => MAINTENANT,
    });
    const r = await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: fauxReseau(PLAN),
      maintenant: () => MAINTENANT,
    });
    expect(r).toMatchObject({ reclassees: 1 });
    expect(lignes.get(`${BASE}/fr/a-propos`)).toMatchObject({ famille: "au_plan" });
  });

  it("ne lit que les sous-plans de pages, jamais ceux d'images", async () => {
    const { prisma } = fauxPrisma({});
    const f = fauxReseau(PLAN);
    await tacheInventaireUrls({
      prisma,
      env: ENV,
      base: BASE,
      fetchImpl: f,
      maintenant: () => MAINTENANT,
    });
    const urls = (f as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes("images-fr"))).toBe(false);
  });

  it("une panne du registre laisse l'inventaire réussir (motif « erreur »)", async () => {
    const { prisma, lignes } = fauxPrisma({ routes: [], chemins: [] });
    const contentGenConfig = {
      findUnique: vi.fn(async () => {
        throw new Error("base indisponible");
      }),
      upsert: vi.fn(),
    };
    const p = Object.assign(prisma, { contentGenConfig }) as never;
    const r = await tacheInventaireUrls({
      prisma: p,
      env: ENV,
      base: BASE,
      fetchImpl: fauxReseau(PLAN),
      maintenant: () => MAINTENANT,
    });
    expect(r).toMatchObject({ issue: "fait", registre: { issue: "saute", motif: "erreur" } });
    expect(lignes.size).toBe(2);
    expect(contentGenConfig.upsert).not.toHaveBeenCalled();
  });

  it("registre des disparues : plan en panne = jamais « tout disparu »", async () => {
    const { prisma, lignes } = fauxPrisma({ routes: [], chemins: [] });
    let config: unknown = null;
    const contentGenConfig = {
      findUnique: vi.fn(async () => (config ? { value: config } : null)),
      upsert: vi.fn(async (a: { update: { value: unknown } }) => {
        config = a.update.value;
        return {};
      }),
    };
    const p = Object.assign(prisma, { contentGenConfig }) as never;
    const base = { prisma: p, env: ENV, base: BASE, maintenant: () => MAINTENANT };
    await tacheInventaireUrls({ ...base, fetchImpl: fauxReseau(PLAN) });
    expect(lignes.size).toBe(2);
    const r = await tacheInventaireUrls({
      ...base,
      fetchImpl: fauxReseau(PLAN, { pagesEnPanne: true }),
    });
    expect(r).toMatchObject({
      issue: "fait",
      registre: { issue: "saute", motif: "plan_illisible" },
    });
    // 1er passage : référence posée ; 2e : seule l'issue « plan illisible » est notée.
    expect(contentGenConfig.upsert).toHaveBeenCalledTimes(2);
    expect(config).toMatchObject({
      dernierTotal: 2,
      disparues: {},
      dernierPassage: { issue: "plan_illisible" },
    });
  });
});
