import { describe, expect, it, vi } from "vitest";

import {
  comparer,
  ecartsDePage,
  extraireTitre,
  extraireTypesJsonLd,
  releverPage,
} from "../analyse";
import { choisirTemoins } from "../echantillon";
import { lirePlansDePages, pagesTemoinsActives, tachePagesTemoins } from "../index";
import {
  CLE_RELEVE_TEMOINS,
  CLE_VERIF_TEMOINS,
  NB_TEMOINS,
  SEUIL_ALERTE,
  type PageTemoin,
  type ReleveTemoins,
} from "../types";
import { construirePagesTemoins, lirePagesTemoins } from "../../lecture-unique/pages-temoins";

const html = (
  o: { titre?: string; canon?: string; robots?: string | undefined; ld?: unknown } = {},
) =>
  `<html><head>${o.titre === undefined ? "" : `<title>${o.titre}</title>`}` +
  (o.canon ? `<link rel="canonical" href="${o.canon}">` : "") +
  (o.robots ? `<meta name="robots" content="${o.robots}">` : "") +
  (o.ld ? `<script type="application/ld+json">${JSON.stringify(o.ld)}</script>` : "") +
  `</head><body>x</body></html>`;
const ok = (corps: string) => ({ statut: 200, enTeteRobots: null, corps });

describe("releverPage : ce qu'on retient d'une page", () => {
  it("titre décodé, canonique en chemin, robots, types JSON-LD (dont @graph), triés sans doublon", () => {
    const p = releverPage(
      ok(
        html({
          titre: "  Formation &amp; IA  ",
          canon: "https://axion-ia.com/fr/tarifs/",
          ld: { "@graph": [{ "@type": "Organization" }, { "@type": ["Service", "Organization"] }] },
        }),
      ),
    );
    expect(p).toEqual({
      s: 200,
      t: "Formation & IA",
      c: "/fr/tarifs",
      n: false,
      j: ["Organization", "Service"],
    });
  });
  it("noindex par balise ou par en-tête ; statut non 200 ; page illisible", () => {
    expect(releverPage(ok(html({ robots: "noindex, follow" }))).n).toBe(true);
    expect(releverPage({ statut: 200, enTeteRobots: "noindex", corps: html() }).n).toBe(true);
    expect(releverPage({ statut: 404, enTeteRobots: null, corps: "" })).toEqual({
      s: 404,
      t: "",
      c: null,
      n: false,
      j: [],
    });
    expect(releverPage(null).s).toBeNull();
  });
  it("bloc JSON-LD illisible ignoré, titre absent = vide", () => {
    expect(extraireTypesJsonLd('<script type="application/ld+json">{pas du json</script>')).toEqual(
      [],
    );
    expect(extraireTitre("<html></html>")).toBe("");
  });
});

const base: PageTemoin = {
  s: 200,
  t: "Titre",
  c: "/fr/a",
  n: false,
  j: ["Organization", "Service"],
};
describe("ecartsDePage : régressions et simples changements", () => {
  it("rien ne bouge → aucun écart", () => expect(ecartsDePage(base, base)).toEqual([]));
  it("statut 200 → 500 = statut (seul écart retenu) ; 200 → illisible n'est PAS une régression", () => {
    expect(ecartsDePage(base, { ...base, s: 500, t: "", c: null })).toEqual(["statut"]);
    expect(ecartsDePage(base, { s: null, t: "", c: null, n: false, j: [] })).toEqual([]);
  });
  it("devient noindex, canonique perdue ou changée, JSON-LD perdu, titre vidé", () => {
    expect(ecartsDePage(base, { ...base, n: true })).toEqual(["robots"]);
    expect(ecartsDePage(base, { ...base, c: null })).toEqual(["canonique"]);
    expect(ecartsDePage(base, { ...base, c: "/fr/b" })).toEqual(["canonique"]);
    expect(ecartsDePage(base, { ...base, j: ["Organization"] })).toEqual(["jsonld"]);
    expect(ecartsDePage(base, { ...base, t: "" })).toEqual(["titre_vide"]);
  });
  it("un titre retouché n'est PAS une régression ; un JSON-LD AJOUTÉ non plus ; noindex qui se lève non plus", () => {
    expect(ecartsDePage(base, { ...base, t: "Autre titre" })).toEqual(["titre_change"]);
    expect(ecartsDePage(base, { ...base, j: [...base.j, "FAQPage"] })).toEqual([]);
    expect(ecartsDePage({ ...base, n: true }, base)).toEqual([]);
  });
  it("une page illisible AVANT ne sert pas de référence ; une page qui n'était pas 200 non plus", () => {
    expect(ecartsDePage({ s: null, t: "", c: null, n: false, j: [] }, base)).toEqual([]);
    expect(ecartsDePage({ s: 404, t: "", c: null, n: false, j: [] }, base)).toEqual([]);
  });
});

describe("comparer : pages illisibles comptées à part", () => {
  it("3 pages illisibles après (réseau, délai) : aucune régression, comptées dans `illisibles`", () => {
    const avant: Record<string, PageTemoin> = {};
    const apres: Record<string, PageTemoin> = {};
    for (let i = 0; i < 10; i++) {
      avant[`/p${i}`] = base;
      apres[`/p${i}`] = i < 3 ? { s: null, t: "", c: null, n: false, j: [] } : base;
    }
    const c = comparer(avant, apres);
    expect(c.regressions).toBe(0);
    expect(c.illisibles).toBe(3);
    expect(c.comparees).toBe(7);
  });
});

describe("comparer : pages communes, régressions par PAGE", () => {
  it("compte les pages touchées une fois, ignore les pages absentes d'un côté, borne les exemples", () => {
    const avant: Record<string, PageTemoin> = {};
    const apres: Record<string, PageTemoin> = {};
    for (let i = 0; i < 20; i++) {
      avant[`/p${i}`] = base;
      // Les 15 premières cumulent deux écarts (noindex + titre vide) : 15 pages, pas 30.
      apres[`/p${i}`] = i < 15 ? { ...base, n: true, t: "" } : base;
    }
    avant["/seulement-avant"] = base;
    apres["/seulement-apres"] = base;
    const c = comparer(avant, apres);
    expect(c.comparees).toBe(20);
    expect(c.regressions).toBe(15);
    expect(c.parGenre.robots).toBe(15);
    expect(c.parGenre.titre_vide).toBe(15);
    expect(c.exemples.length).toBeLessThanOrEqual(10);
  });
});

describe("choisirTemoins : déterministe, proportionnel, sans doublon", () => {
  const plan = (n: number, pref: string) =>
    Array.from({ length: n }, (_, i) => `https://axion-ia.com/${pref}/${i}`);
  const plans = new Map([
    ["/sitemap-blog.xml", plan(3000, "blog")],
    ["/sitemap/pages.xml", plan(100, "pages")],
    ["/sitemap-knowledge.xml", plan(10, "savoir")],
  ]);
  it("au plus 200, au moins une par plan, proportionnel, sans doublon", () => {
    const t = choisirTemoins(plans, NB_TEMOINS);
    expect(t).toHaveLength(200);
    expect(new Set(t).size).toBe(200);
    expect(t.some((u) => u.includes("/savoir/"))).toBe(true);
    const blog = t.filter((u) => u.includes("/blog/")).length;
    const pages = t.filter((u) => u.includes("/pages/")).length;
    expect(blog).toBeGreaterThan(pages * 10);
  });
  it("même entrée → mêmes pages (identique d'une mise en ligne à l'autre)", () => {
    expect(choisirTemoins(plans)).toEqual(choisirTemoins(plans));
  });
  it("moins de pages que demandé → toutes ; une URL présente dans deux plans n'est prise qu'une fois", () => {
    const petit = new Map([
      ["/a.xml", ["https://axion-ia.com/x", "https://axion-ia.com/y"]],
      ["/b.xml", ["https://axion-ia.com/x"]],
    ]);
    expect(choisirTemoins(petit).sort()).toEqual([
      "https://axion-ia.com/x",
      "https://axion-ia.com/y",
    ]);
  });
  it("beaucoup de petits plans : jamais plus que le total demandé", () => {
    const m = new Map(
      Array.from({ length: 250 }, (_, i) => [`/p${i}.xml`, plan(2, `p${i}`)] as const),
    );
    expect(choisirTemoins(m, 200).length).toBeLessThanOrEqual(200);
  });
});

// ── La tâche ─────────────────────────────────────────────────────────────────────────────────────
function fausseBase(initial: Record<string, unknown> = {}) {
  const v = new Map<string, unknown>(Object.entries(initial));
  const upsert = vi.fn(
    async (a: { where: { key: string }; update: { value: unknown } }) =>
      void v.set(a.where.key, a.update.value),
  );
  return {
    v,
    upsert,
    prisma: {
      contentGenConfig: {
        findUnique: async (a: { where: { key: string } }) =>
          v.has(a.where.key) ? { value: v.get(a.where.key) } : null,
        upsert,
      },
    } as never,
  };
}
const MAINTENANT = () => new Date("2026-12-08T12:20:00.000Z");
const ENV = { SEO_PAGES_TEMOINS_ENABLED: "true" };
const URLS = Array.from({ length: 6 }, (_, i) => `https://axion-ia.com/fr/page-${i}`);
function lecteur(
  over: {
    titre?: (u: string) => string;
    robots?: (u: string) => string | undefined;
    indexOk?: boolean;
  } = {},
) {
  return vi.fn(async (url: string) => {
    if (url.endsWith("/sitemap-index.xml")) {
      return over.indexOk === false
        ? null
        : ok(
            "<sitemapindex><loc>https://axion-ia.com/sitemap/pages.xml</loc><loc>https://axion-ia.com/sitemaps/images-fr.xml</loc></sitemapindex>",
          );
    }
    if (url.endsWith("/sitemap/pages.xml"))
      return ok(
        `<urlset>${URLS.map((u) => `<loc>${u}</loc>`).join("")}<loc>https://autre.test/x</loc><loc>https://axion-ia.com/doc.pdf</loc></urlset>`,
      );
    return ok(
      html({
        titre: over.titre?.(url) ?? "Titre",
        canon: url,
        robots: over.robots?.(url),
        ld: { "@type": "Organization" },
      }),
    );
  });
}

describe("tâche pages-temoins", () => {
  it("ÉTEINTE par défaut : seul « true » exact l'allume ; éteinte, aucune lecture, aucune écriture", async () => {
    for (const v of [undefined, "1", "TRUE", " true", "oui"]) {
      expect(pagesTemoinsActives({ SEO_PAGES_TEMOINS_ENABLED: v })).toBe(false);
    }
    const f = fausseBase();
    const lire = lecteur();
    const lireSha = vi.fn(async () => "abc1234");
    expect(
      await tachePagesTemoins({ prisma: f.prisma, lire, lireSha, env: {}, maintenant: MAINTENANT }),
    ).toEqual({ issue: "saute", motif: "pages_temoins_eteintes" });
    expect(lire).not.toHaveBeenCalled();
    expect(lireSha).not.toHaveBeenCalled();
    expect(f.upsert).not.toHaveBeenCalled();
  });
  it("première version vue : relevé gardé, aucune comparaison, aucune alerte", async () => {
    const f = fausseBase();
    const alerter = vi.fn(async () => true);
    const r = await tachePagesTemoins({
      prisma: f.prisma,
      lire: lecteur(),
      lireSha: async () => "aaaaaaa1",
      alerter,
      env: ENV,
      maintenant: MAINTENANT,
    });
    expect(r).toMatchObject({ issue: "fait", amorcage: true, lues: 6, alerte: false });
    const rel = f.v.get(CLE_RELEVE_TEMOINS) as ReleveTemoins;
    expect(rel.sha).toBe("aaaaaaa1");
    expect(rel.dernier).toBeNull();
    expect(Object.keys(rel.pages).sort()).toEqual(URLS.map((u) => new URL(u).pathname).sort());
    expect(alerter).not.toHaveBeenCalled();
  });
  it("même version : une seule requête (le SHA), aucun relevé réécrit, seule la petite ligne de vérification", async () => {
    const f = fausseBase();
    await tachePagesTemoins({
      prisma: f.prisma,
      lire: lecteur(),
      lireSha: async () => "aaaaaaa1",
      env: ENV,
      maintenant: MAINTENANT,
    });
    f.upsert.mockClear();
    const lire = lecteur();
    const r = await tachePagesTemoins({
      prisma: f.prisma,
      lire,
      lireSha: async () => "aaaaaaa1",
      env: ENV,
      maintenant: MAINTENANT,
    });
    expect(r).toEqual({ issue: "saute", motif: "meme_version" });
    expect(lire).not.toHaveBeenCalled();
    expect(f.upsert.mock.calls.map((c) => (c[0] as { where: { key: string } }).where.key)).toEqual([
      CLE_VERIF_TEMOINS,
    ]);
  });
  it("moins de SEUIL_ALERTE pages illisibles (délai, bascule de conteneur) : aucune alerte, et leur référence est conservée", async () => {
    const f = fausseBase();
    await tachePagesTemoins({
      prisma: f.prisma,
      lire: lecteur(),
      lireSha: async () => "aaaaaaa1",
      env: ENV,
      maintenant: MAINTENANT,
    });
    const alerter = vi.fn(async () => true);
    const base2 = lecteur();
    const reseau = vi.fn(async (url: string) =>
      URLS.indexOf(url) >= 0 && URLS.indexOf(url) < SEUIL_ALERTE - 1 ? null : base2(url),
    );
    const r = await tachePagesTemoins({
      prisma: f.prisma,
      lire: reseau,
      lireSha: async () => "bbbbbbb2",
      alerter,
      env: ENV,
      maintenant: MAINTENANT,
    });
    expect(r).toMatchObject({ issue: "fait", regressions: 0, alerte: false });
    expect(alerter).not.toHaveBeenCalled();
    const rel = f.v.get(CLE_RELEVE_TEMOINS) as ReleveTemoins;
    for (const u of URLS.slice(0, SEUIL_ALERTE - 1)) {
      expect(rel.pages[new URL(u).pathname]?.s).toBe(200); // référence précédente gardée
    }
  });
  it("≥ SEUIL_ALERTE pages illisibles : relevé NON marqué fait, alerte distincte, nouvel essai au passage suivant", async () => {
    const f = fausseBase();
    await tachePagesTemoins({
      prisma: f.prisma,
      lire: lecteur(),
      lireSha: async () => "aaaaaaa1",
      env: ENV,
      maintenant: MAINTENANT,
    });
    const alerter = vi.fn(async (_a: { titre: string; detail: string; cle: string }) => true);
    const base2 = lecteur();
    const muet = async (url: string) =>
      URLS.indexOf(url) >= 0 && URLS.indexOf(url) < SEUIL_ALERTE ? null : base2(url);
    const r = await tachePagesTemoins({
      prisma: f.prisma,
      lire: muet,
      lireSha: async () => "bbbbbbb2",
      alerter,
      env: ENV,
      maintenant: MAINTENANT,
    });
    expect(r).toEqual({ issue: "saute", motif: "pages_illisibles_en_masse" });
    expect(alerter).toHaveBeenCalledTimes(1);
    expect(alerter.mock.calls[0]![0]).toMatchObject({
      titre: expect.stringContaining("illisibles en masse"),
      cle: "seo-pages-temoins-illisibles:bbbbbbb2",
    });
    // Le relevé de la version précédente reste la référence : la version bbbbbbb2 sera relue.
    expect((f.v.get(CLE_RELEVE_TEMOINS) as ReleveTemoins).sha).toBe("aaaaaaa1");
    const r2 = await tachePagesTemoins({
      prisma: f.prisma,
      lire: base2,
      lireSha: async () => "bbbbbbb2",
      alerter,
      env: ENV,
      maintenant: MAINTENANT,
    });
    expect(r2).toMatchObject({ issue: "fait" });
    expect((f.v.get(CLE_RELEVE_TEMOINS) as ReleveTemoins).sha).toBe("bbbbbbb2");
  });
  it("nouvelle version avec ≥ seuil de régressions : relevé comparé, alerte UNE fois, avec la clé de la version", async () => {
    const f = fausseBase();
    await tachePagesTemoins({
      prisma: f.prisma,
      lire: lecteur(),
      lireSha: async () => "aaaaaaa1",
      env: ENV,
      maintenant: MAINTENANT,
    });
    const alerter = vi.fn(async () => true);
    const casse = lecteur({
      robots: (u) => (URLS.indexOf(u) < SEUIL_ALERTE ? "noindex" : undefined),
    });
    const r = await tachePagesTemoins({
      prisma: f.prisma,
      lire: casse,
      lireSha: async () => "bbbbbbb2",
      alerter,
      env: ENV,
      maintenant: MAINTENANT,
    });
    expect(r).toMatchObject({
      issue: "fait",
      amorcage: false,
      regressions: SEUIL_ALERTE,
      alerte: true,
    });
    expect(alerter).toHaveBeenCalledTimes(1);
    const a = (alerter.mock.calls[0] as unknown as [{ cle: string; detail: string }])[0];
    expect(a.cle).toBe("seo-pages-temoins:bbbbbbb2");
    expect(a.detail).toContain("robots 3");
    expect(a.detail).not.toContain("https://");
    expect((f.v.get(CLE_RELEVE_TEMOINS) as ReleveTemoins).dernier).toMatchObject({
      precedentSha: "aaaaaaa1",
      alerte: true,
    });
  });
  it("sous le seuil : relevé gardé, comparaison visible, PAS d'alerte ; titres retouchés : pas de régression", async () => {
    const f = fausseBase();
    await tachePagesTemoins({
      prisma: f.prisma,
      lire: lecteur(),
      lireSha: async () => "aaaaaaa1",
      env: ENV,
      maintenant: MAINTENANT,
    });
    const alerter = vi.fn(async () => true);
    const un = lecteur({
      robots: (u) => (u === URLS[0] ? "noindex" : undefined),
      titre: () => "Titre retouché",
    });
    const r = await tachePagesTemoins({
      prisma: f.prisma,
      lire: un,
      lireSha: async () => "bbbbbbb2",
      alerter,
      env: ENV,
      maintenant: MAINTENANT,
    });
    expect(r).toMatchObject({ regressions: 1, alerte: false });
    expect(alerter).not.toHaveBeenCalled();
  });
  it("sources illisibles : jamais de relevé ni d'alerte, le motif est écrit", async () => {
    for (const [lireSha, lire, motif] of [
      [async () => null, lecteur(), "sha_illisible"],
      [async () => "ccccccc3", lecteur({ indexOk: false }), "plans_illisibles"],
    ] as const) {
      const f = fausseBase();
      const alerter = vi.fn(async () => true);
      const r = await tachePagesTemoins({
        prisma: f.prisma,
        lire,
        lireSha,
        alerter,
        env: ENV,
        maintenant: MAINTENANT,
      });
      expect(r).toEqual({ issue: "saute", motif });
      expect(f.v.has(CLE_RELEVE_TEMOINS)).toBe(false);
      expect(f.v.get(CLE_VERIF_TEMOINS)).toMatchObject({ motif });
      expect(alerter).not.toHaveBeenCalled();
    }
  });
  it("lirePlansDePages : seulement l'hôte du site, sans paramètre ni fichier, plans d'images exclus", async () => {
    const plans = await lirePlansDePages(lecteur());
    expect([...plans!.keys()]).toEqual(["/sitemap/pages.xml"]);
    expect(plans!.get("/sitemap/pages.xml")).toHaveLength(6);
  });
});

describe("lecture : état pour l'écran", () => {
  const releve = (dernier: ReleveTemoins["dernier"]): ReleveTemoins => ({
    sha: "aaaaaaa1",
    releveLe: "2026-12-08T10:00:00.000Z",
    pages: { "/a": base, "/b": base },
    dernier,
  });
  it("rien → vide ; valeur corrompue → null", () => {
    expect(construirePagesTemoins(null, null, MAINTENANT())).toEqual({ etat: "vide" });
    expect(construirePagesTemoins({ nimporte: 1 }, null, MAINTENANT())).toBeNull();
  });
  it("périmé seulement si la VÉRIFICATION n'a plus lieu (une version inchangée n'est pas une panne)", () => {
    const frais = construirePagesTemoins(
      releve(null),
      { verifieLe: "2026-12-08T12:00:00.000Z" },
      MAINTENANT(),
    );
    expect(frais).toMatchObject({ etat: "ok", perime: false, pagesLues: 2, comparaison: null });
    const vieux = construirePagesTemoins(
      releve(null),
      { verifieLe: "2026-12-08T08:00:00.000Z" },
      MAINTENANT(),
    );
    expect(vieux).toMatchObject({ perime: true });
    expect(construirePagesTemoins(releve(null), null, MAINTENANT())).toMatchObject({
      perime: true,
    });
  });
  it("expose la comparaison", async () => {
    const c = comparer({ "/a": base }, { "/a": { ...base, n: true } });
    const f = fausseBase({
      [CLE_RELEVE_TEMOINS]: releve({ precedentSha: "0000000", comparaison: c, alerte: false }),
      [CLE_VERIF_TEMOINS]: { verifieLe: "2026-12-08T12:10:00.000Z" },
    });
    const l = await lirePagesTemoins(f.prisma, MAINTENANT());
    expect(l).toMatchObject({
      etat: "ok",
      comparaison: { regressions: 1, comparees: 1, alerte: false },
    });
    const ko = {
      contentGenConfig: {
        findUnique: async () => {
          throw new Error("x");
        },
      },
    } as never;
    expect(await lirePagesTemoins(ko, MAINTENANT())).toBeNull();
  });
});
