import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

type Alerte = { titre: string; detail: string; cle: string };
import { texteBorne } from "../lecture";
import {
  PLANS_CANDIDATS_ORPHELINS,
  PLANS_RETIRES_VOULUS,
  connusDeGoogleAbsents,
  orphelins,
  plansListesEnDefaut,
  plansPerdus,
  tachePlansDuSiteIndex,
} from "..";
import { evaluerLastmod, mesurerLastmod } from "../lastmod";

const ENV = { SEO_PLANS_DU_SITE_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" };

describe("détecteurs d'index", () => {
  it("plan listé : 200 plein, 200 vide, 503, 404, injoignable", () => {
    const r = plansListesEnDefaut([
      { chemin: "/a.xml", statut: 200, urls: 3 },
      { chemin: "/b.xml", statut: 200, urls: 0 },
      { chemin: "/c.xml", statut: 503, urls: 0 },
      { chemin: "/d.xml", statut: 404, urls: 0 },
      { chemin: "/e.xml", statut: null, urls: 0 },
    ]);
    expect(r.map((x) => [x.chemin, x.motif])).toEqual([
      ["/b.xml", "vide"],
      ["/c.xml", "erreur_http"],
      ["/d.xml", "erreur_http"],
      ["/e.xml", "injoignable"],
    ]);
  });
  it("orphelin : 200 plein hors index ; « retiré voulu » sans alerte", () => {
    const r = orphelins(
      [
        { chemin: "/nouveau.xml", statut: 200, urls: 2 },
        { chemin: PLANS_RETIRES_VOULUS[0]!, statut: 200, urls: 4 },
        { chemin: "/vide.xml", statut: 200, urls: 0 },
        { chemin: "/absent.xml", statut: 404, urls: 0 },
      ],
      new Set(),
    );
    expect(r.orphelins).toEqual([{ motif: "orphelin", chemin: "/nouveau.xml" }]);
    expect(r.retiresVoulus).toEqual([PLANS_RETIRES_VOULUS[0]]);
  });
  it("plan connu de Google absent de l'index : proposition, index lui-même ignoré", () => {
    const r = connusDeGoogleAbsents(
      [
        "https://exemple.test/sitemap-index.xml",
        "https://exemple.test/a.xml",
        "https://exemple.test/vieux.xml",
        "https://exemple.test/vieux.xml",
      ],
      new Set(["/a.xml"]),
    );
    expect(r).toEqual([{ motif: "inconnu_de_l_index_google", chemin: "/vieux.xml" }]);
  });
  it("index qui perd un plan d'un jour à l'autre", () => {
    expect(plansPerdus(["/a.xml", "/b.xml"], new Set(["/a.xml"]))).toEqual([
      { motif: "plan_perdu", chemin: "/b.xml" },
    ]);
    expect(plansPerdus(null, new Set())).toEqual([]);
  });
});

describe("liste fermée des plans du code", () => {
  it("égale aux routes de plans présentes sur le disque (hors index)", () => {
    const app = join(process.cwd(), "src/app");
    const surDisque = [
      ...readdirSync(app)
        .filter((d) => /^sitemap-.+\.xml$/.test(d) && d !== "sitemap-index.xml")
        .filter((d) => existsSync(join(app, d, "route.ts")))
        .map((d) => `/${d}`),
      ...readdirSync(join(app, "sitemaps"))
        .filter((d) => existsSync(join(app, "sitemaps", d, "route.ts")))
        .map((d) => `/sitemaps/${d}`),
    ].sort();
    expect([...PLANS_CANDIDATS_ORPHELINS].sort()).toEqual(surDisque);
    for (const v of PLANS_RETIRES_VOULUS) expect(PLANS_CANDIDATS_ORPHELINS).toContain(v);
  });
});

describe("lecture bornée", () => {
  it("s'arrête à la borne sans lire la suite", async () => {
    let tires = 0;
    const flux = new ReadableStream<Uint8Array>({
      pull(c) {
        tires += 1;
        if (tires > 1000) return c.close();
        c.enqueue(new TextEncoder().encode("x".repeat(1000)));
      },
    });
    const t = await texteBorne(new Response(flux), 2500);
    expect(t.length).toBe(2500);
    expect(tires).toBeLessThan(10);
  });
  it("corps court : lu en entier, UTF-8 intact", async () => {
    expect(await texteBorne(new Response("éà<urlset/>"), 1000)).toBe("éà<urlset/>");
  });
});

function monde(corps: Record<string, { statut: number; xml: string }>, jour = "2026-12-16") {
  let stocke: unknown = null;
  const fetchImpl = vi.fn(async (u: string | URL | Request) => {
    const c = corps[new URL(String(u)).pathname];
    return c ? new Response(c.xml, { status: c.statut }) : new Response("", { status: 404 });
  }) as unknown as typeof fetch;
  const prisma = {
    contentGenConfig: {
      findUnique: vi.fn(async () => (stocke ? { value: stocke } : null)),
      upsert: vi.fn(async (a: { create: { value: unknown } }) => {
        stocke = a.create.value;
        return {};
      }),
    },
  } as never;
  return { fetchImpl, prisma, maintenant: () => new Date(`${jour}T10:00:00Z`) };
}
const idx = (...p: string[]) =>
  `<sitemapindex>${p.map((x) => `<sitemap><loc>https://exemple.test${x}</loc></sitemap>`).join("")}</sitemapindex>`;
const pageDe = (n: string) => `<urlset><url><loc>https://axion-ia.com/${n}</loc></url></urlset>`;
const plein = pageDe("p");

describe("tachePlansDuSiteIndex", () => {
  it("éteinte par défaut : aucune lecture", async () => {
    const m = monde({});
    expect(await tachePlansDuSiteIndex({ ...m, env: {} })).toEqual({
      issue: "saute",
      motif: "eteint",
    });
    expect(m.fetchImpl).not.toHaveBeenCalled();
  });
  it("plan vide, plan 503 et orphelin : alertes ; Google absent : proposition seulement", async () => {
    const m = monde({
      "/sitemap-index.xml": { statut: 200, xml: idx("/a.xml", "/b.xml", "/c.xml") },
      "/a.xml": { statut: 200, xml: plein },
      "/b.xml": { statut: 200, xml: "<urlset></urlset>" },
      "/c.xml": { statut: 503, xml: "" },
      "/sitemap-images-villes-t2.xml": { statut: 200, xml: plein },
    });
    const alerter = vi.fn(async (_a: Alerte) => true);
    const r = await tachePlansDuSiteIndex({
      ...m,
      env: ENV,
      base: "https://exemple.test",
      alerter,
      plansGoogle: async () => ["https://exemple.test/ancien.xml"],
    });
    expect(r).toEqual({
      issue: "fait",
      plans: 3,
      anomalies: 3,
      alertes: 3,
      illisibles: 1,
      constatsLastmod: 0,
      defautsQualite: 0,
    });
    const cles = alerter.mock.calls.map((c) => (c[0] as { cle: string }).cle);
    expect(cles).toEqual([
      "seo-plans-index:vide:/b.xml",
      "seo-plans-index:erreur_http:/c.xml",
      "seo-plans-index:inconnu_de_l_index_google:/ancien.xml",
    ]);
  });
  it("le lendemain, l'index a perdu un plan : une alerte", async () => {
    const m = monde({
      "/sitemap-index.xml": { statut: 200, xml: idx("/a.xml", "/b.xml") },
      "/a.xml": { statut: 200, xml: pageDe("a") },
      "/b.xml": { statut: 200, xml: pageDe("b") },
    });
    const alerter = vi.fn(async (_a: Alerte) => true);
    await tachePlansDuSiteIndex({ ...m, env: ENV, base: "https://exemple.test", alerter });
    expect(alerter).not.toHaveBeenCalled();
    const m2 = {
      ...m,
      maintenant: () => new Date("2026-12-17T10:00:00Z"),
      fetchImpl: monde({
        "/sitemap-index.xml": { statut: 200, xml: idx("/a.xml") },
        "/a.xml": { statut: 200, xml: plein },
      }).fetchImpl,
    };
    await tachePlansDuSiteIndex({ ...m2, env: ENV, base: "https://exemple.test", alerter });
    expect((alerter.mock.calls[0]![0] as { cle: string }).cle).toBe(
      "seo-plans-index:plan_perdu:/b.xml",
    );
  });
  it("plan du code servi plein hors de l'index : orphelin alerté ; plan conditionnel vide : rien", async () => {
    const m = monde({
      "/sitemap-index.xml": { statut: 200, xml: idx("/a.xml") },
      "/a.xml": { statut: 200, xml: plein },
      "/sitemap-presse.xml": { statut: 200, xml: plein },
      "/sitemap-news.xml": { statut: 200, xml: "<urlset></urlset>" },
      "/sitemap-images-villes-t2.xml": { statut: 200, xml: plein },
    });
    const alerter = vi.fn(async (_a: Alerte) => true);
    const r = await tachePlansDuSiteIndex({
      ...m,
      env: ENV,
      base: "https://exemple.test",
      alerter,
    });
    expect(r).toMatchObject({ issue: "fait", anomalies: 1 });
    expect(alerter.mock.calls.map((c) => (c[0] as { cle: string }).cle)).toEqual([
      "seo-plans-index:orphelin:/sitemap-presse.xml",
    ]);
  });
  it("défaut qui dure : une seule alerte, ré-armée après correction", async () => {
    const lignes: Record<string, { statut: number; xml: string }> = {
      "/sitemap-index.xml": { statut: 200, xml: idx("/a.xml") },
      "/a.xml": { statut: 200, xml: "<urlset></urlset>" },
    };
    const m = monde(lignes);
    const alerter = vi.fn(async (_a: Alerte) => true);
    const passer = (jour: string) =>
      tachePlansDuSiteIndex({
        ...m,
        env: ENV,
        base: "https://exemple.test",
        alerter,
        maintenant: () => new Date(`${jour}T10:00:00Z`),
      });
    await passer("2026-12-16");
    await passer("2026-12-17");
    expect(alerter).toHaveBeenCalledTimes(1);
    lignes["/a.xml"] = { statut: 200, xml: plein };
    await passer("2026-12-18");
    lignes["/a.xml"] = { statut: 200, xml: "<urlset></urlset>" };
    await passer("2026-12-19");
    expect(alerter).toHaveBeenCalledTimes(2);
  });
  it("défaut qui dure : l'écran le montre chaque jour (constats), l'alerte ne part qu'une fois", async () => {
    const m = monde({
      "/sitemap-index.xml": { statut: 200, xml: idx("/a.xml") },
      "/a.xml": { statut: 503, xml: "" },
    });
    const alerter = vi.fn(async (_a: Alerte) => true);
    for (const jour of ["2026-12-16", "2026-12-17", "2026-12-18"]) {
      await tachePlansDuSiteIndex({
        ...m,
        env: ENV,
        base: "https://exemple.test",
        alerter,
        maintenant: () => new Date(`${jour}T10:00:00Z`),
      });
    }
    expect(alerter).toHaveBeenCalledTimes(1);
    const prisma = m.prisma as unknown as {
      contentGenConfig: { findUnique: () => Promise<{ value: Record<string, unknown> }> };
    };
    const etat = (await prisma.contentGenConfig.findUnique()).value;
    expect(etat["alertes"]).toHaveLength(1);
    expect(etat["constats"]).toHaveLength(1);
  });
  it("alerte non partie : retentée le lendemain", async () => {
    const m = monde({
      "/sitemap-index.xml": { statut: 200, xml: idx("/a.xml") },
      "/a.xml": { statut: 200, xml: "<urlset></urlset>" },
    });
    const alerter = vi.fn(async (_a: Alerte) => false);
    for (const jour of ["2026-12-16", "2026-12-17"]) {
      await tachePlansDuSiteIndex({
        ...m,
        env: ENV,
        base: "https://exemple.test",
        alerter,
        maintenant: () => new Date(`${jour}T10:00:00Z`),
      });
    }
    expect(alerter).toHaveBeenCalledTimes(2);
  });
  it("plan d'actualités vide par nature, retiré de l'index : ni « perdu » ni « à retirer »", async () => {
    const lignes: Record<string, { statut: number; xml: string }> = {
      "/sitemap-index.xml": { statut: 200, xml: idx("/a.xml", "/sitemap-news.xml") },
      "/a.xml": { statut: 200, xml: plein },
      "/sitemap-news.xml": { statut: 200, xml: plein },
    };
    const m = monde(lignes);
    const alerter = vi.fn(async (_a: Alerte) => true);
    const commun = {
      ...m,
      env: ENV,
      base: "https://exemple.test",
      alerter,
      plansGoogle: async () => ["https://exemple.test/sitemap-news.xml"],
    };
    await tachePlansDuSiteIndex({ ...commun, maintenant: () => new Date("2026-12-18T10:00:00Z") });
    lignes["/sitemap-index.xml"] = { statut: 200, xml: idx("/a.xml") };
    lignes["/sitemap-news.xml"] = { statut: 200, xml: "<urlset></urlset>" };
    const r = await tachePlansDuSiteIndex({
      ...commun,
      maintenant: () => new Date("2026-12-19T10:00:00Z"),
    });
    expect(r).toMatchObject({ issue: "fait", anomalies: 0 });
  });
  it("Search Console illisible : le détecteur se tait", async () => {
    const m = monde({
      "/sitemap-index.xml": { statut: 200, xml: idx("/a.xml") },
      "/a.xml": { statut: 200, xml: plein },
    });
    const alerter = vi.fn(async (_a: Alerte) => true);
    const r = await tachePlansDuSiteIndex({
      ...m,
      env: ENV,
      base: "https://exemple.test",
      alerter,
      plansGoogle: async () => null,
    });
    expect(r).toMatchObject({ issue: "fait", anomalies: 0 });
  });
});

describe("lastmod honnêtes (P-sitemap-3)", () => {
  const plan = (d: string, n = 1) =>
    `<urlset>${Array.from({ length: n }, (_, i) => `<url><loc>https://exemple.test/p${i}</loc><lastmod>${d}</lastmod></url>`).join("")}</urlset>`;
  const now = new Date("2026-12-16T10:00:00Z");
  const base = { chemin: "/a.xml", maintenant: now };

  it("index = max des enfants : plus ancien → sous-déclare ; égal → rien", () => {
    const mesure = mesurerLastmod(plan("2026-12-10T08:00:00Z"));
    const ok = evaluerLastmod({
      ...base,
      mesure,
      lastmodIndex: new Date("2026-12-10T08:00:00Z"),
      avant: null,
    });
    expect(ok.constats).toEqual([]);
    const ko = evaluerLastmod({
      ...base,
      mesure,
      lastmodIndex: new Date("2026-12-01T00:00:00Z"),
      avant: null,
    });
    expect(ko.constats.map((c) => c.motif)).toEqual(["index_sous_declare"]);
  });
  it("date dans le futur (plus d'une heure) signalée", () => {
    const r = evaluerLastmod({
      ...base,
      mesure: mesurerLastmod(plan("2026-12-20T00:00:00Z")),
      lastmodIndex: new Date("2026-12-20T00:00:00Z"),
      avant: null,
    });
    expect(r.constats.map((c) => c.motif)).toEqual(["lastmod_futur"]);
  });
  it("date d'index qui avance sans changement : alerte au 2e jour seulement", () => {
    const mesure = mesurerLastmod(plan("2026-12-10T08:00:00Z"));
    const j1 = evaluerLastmod({
      ...base,
      mesure,
      lastmodIndex: new Date("2026-12-10T08:00:00Z"),
      avant: null,
    });
    const j2 = evaluerLastmod({
      ...base,
      mesure,
      lastmodIndex: new Date("2026-12-11T08:00:00Z"),
      avant: j1.memoire,
    });
    expect(j2.memoire.avances).toBe(1);
    expect(j2.constats.map((c) => c.motif)).not.toContain("lastmod_mensonger");
    const j3 = evaluerLastmod({
      ...base,
      mesure,
      lastmodIndex: new Date("2026-12-12T08:00:00Z"),
      avant: j2.memoire,
    });
    expect(j3.constats.map((c) => c.motif)).toContain("lastmod_mensonger");
    // Le contenu change : le compteur repart de zéro.
    const j4 = evaluerLastmod({
      ...base,
      mesure: mesurerLastmod(plan("2026-12-13T08:00:00Z")),
      lastmodIndex: new Date("2026-12-13T08:00:00Z"),
      avant: j3.memoire,
    });
    expect(j4.memoire.avances).toBe(0);
  });
  it("≥ 50 adresses à une seule date : info, sans alerte", () => {
    const r = evaluerLastmod({
      ...base,
      mesure: mesurerLastmod(plan("2026-12-10T08:00:00Z", 60)),
      lastmodIndex: new Date("2026-12-10T08:00:00Z"),
      avant: null,
    });
    expect(r.constats).toEqual([{ motif: "lastmod_uniforme", chemin: "/a.xml", info: true }]);
  });
  it("deux relevés sans changement de contenu : empreinte identique", () => {
    expect(mesurerLastmod(plan("2026-12-10T08:00:00Z", 3)).empreinte).toBe(
      mesurerLastmod(plan("2026-12-10T08:00:00Z", 3)).empreinte,
    );
  });
});

describe("tâche : mémoire des dates d'un plan illisible un jour", () => {
  const indexDate = (d: string) =>
    `<sitemapindex><sitemap><loc>https://exemple.test/a.xml</loc><lastmod>${d}</lastmod></sitemap></sitemapindex>`;
  const contenu = `<urlset><url><loc>https://exemple.test/p</loc><lastmod>2026-12-01T00:00:00Z</lastmod></url></urlset>`;
  it("plan lu, puis en 503, puis relu : la mémoire de la veille est gardée", async () => {
    const m = monde({
      "/sitemap-index.xml": { statut: 200, xml: indexDate("2026-12-16T08:00:00Z") },
      "/a.xml": { statut: 200, xml: contenu },
    });
    await tachePlansDuSiteIndex({ ...m, env: ENV, base: "https://exemple.test" });
    const j2 = monde(
      {
        "/sitemap-index.xml": { statut: 200, xml: indexDate("2026-12-17T08:00:00Z") },
        "/a.xml": { statut: 503, xml: "" },
      },
      "2026-12-17",
    );
    await tachePlansDuSiteIndex({
      ...m,
      fetchImpl: j2.fetchImpl,
      maintenant: j2.maintenant,
      env: ENV,
      base: "https://exemple.test",
    });
    const etat = (
      m.prisma as unknown as {
        contentGenConfig: { upsert: { mock: { calls: Array<[{ update: { value: unknown } }]> } } };
      }
    ).contentGenConfig.upsert.mock.calls[1]![0].update.value as {
      lastmods: Record<string, { lastmodIndex: string | null }>;
    };
    expect(etat.lastmods["/a.xml"]?.lastmodIndex).toBe("2026-12-16T08:00:00.000Z");
  });
});

describe("date d'index au jour seul", () => {
  const xml = `<urlset><url><loc>https://exemple.test/a</loc><lastmod>2026-12-20T10:00:00Z</lastmod></url></urlset>`;
  const motifs = (index: string) =>
    evaluerLastmod({
      chemin: "/sitemap-blog.xml",
      mesure: mesurerLastmod(xml),
      lastmodIndex: new Date(index),
      avant: null,
      maintenant: new Date("2026-12-22T00:00:00Z"),
    }).constats.map((c) => c.motif);
  it("couvre toute la journée, pas la veille", () => {
    expect(motifs("2026-12-20")).toEqual([]);
    expect(motifs("2026-12-19")).toEqual(["index_sous_declare"]);
  });
});
