import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { analyserHtml, normaliserUrl, verdictPublication } from "../analyse";
import {
  lireJournal,
  tacheControlePublication,
  viderCachePlans,
  type ReponseLue,
} from "../controle";
import { typeDepuisUrl } from "../planifier";
import {
  CLE_CONFIG_CONTROLE_PUBLICATION,
  PLANS_PAR_TYPE,
  type ControlePublicationJobData,
} from "../types";

beforeEach(() => viderCachePlans());

const H = "https://axion-ia.com";
const URL1 = `${H}/fr/blog/mon-article`;
// N11 : toute page de contenu porte désormais un fil d'Ariane dont le dernier élément est sa propre adresse.
const ldPour = (u: string) =>
  `<script type="application/ld+json">{"@graph":[{"@type":"Article"},{"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Accueil","item":"${H}/fr"},{"@type":"ListItem","position":2,"name":"Article","item":"${u}"}]}]}</script>`;
const LD = ldPour(URL1);
const page = (o: { robots?: string; canon?: string; ld?: string } = {}) =>
  `<html><head>${o.robots ? `<meta name="robots" content="${o.robots}">` : ""}<link rel="canonical" href="${o.canon ?? URL1}">${o.ld ?? ldPour(o.canon ?? URL1)}</head><body></body></html>`;
const plan = (...urls: string[]) =>
  `<urlset>${urls.map((u) => `<url><loc>${u}</loc></url>`).join("")}</urlset>`;
const ok = (corps: string, enTeteRobots: string | null = null): ReponseLue => ({
  statut: 200,
  enTeteRobots,
  corps,
});
const ENV = { CONTROLE_PUBLICATION_ENABLED: "true" };
const JOB: ControlePublicationJobData = { type: "article", url: URL1, origine: "test" };

function faux() {
  const upsert = vi.fn().mockResolvedValue({});
  const findUnique = vi.fn().mockResolvedValue(null);
  return { upsert, prisma: { contentGenConfig: { upsert, findUnique } } as never };
}
function lecteur(p: string, planXml: string | null) {
  return async (u: string): Promise<ReponseLue | null> => {
    if (u === URL1) return ok(p);
    if (u.split("?")[0]!.endsWith(".xml"))
      return planXml === null ? { statut: 404, enTeteRobots: null, corps: "" } : ok(planXml);
    return null;
  };
}

describe("analyse pure", () => {
  it("décode les entités avant de comparer : &amp; de la canonique = & de l'adresse", () => {
    const u = `${H}/fr/galerie?a=1&b=2`;
    const a = analyserHtml(page({ canon: `${H}/fr/galerie?a=1&amp;b=2` }), null);
    expect(normaliserUrl(a.canonique!)).toBe(normaliserUrl(u));
    expect(verdictPublication({ statut: 200, analyse: a, url: u, dansPlan: true })).toEqual([]);
  });
  it("noindex par balise OU par en-tête X-Robots-Tag", () => {
    expect(analyserHtml(page({ robots: "noindex, follow" }), null).noindex).toBe(true);
    expect(analyserHtml(page(), "noindex").noindex).toBe(true);
    expect(analyserHtml(page(), null).noindex).toBe(false);
  });
  it("chaque défaut est détecté", () => {
    const base = { statut: 200, url: URL1, dansPlan: true as boolean | null };
    const a = (h: string, e: string | null = null) => analyserHtml(h, e);
    expect(verdictPublication({ ...base, statut: 404, analyse: null })).toEqual(["statut_non_200"]);
    expect(verdictPublication({ ...base, statut: 301, analyse: null })).toEqual(["statut_non_200"]);
    expect(verdictPublication({ ...base, statut: null, analyse: null })).toEqual([
      "page_illisible",
    ]);
    expect(verdictPublication({ ...base, analyse: a(page()), dansPlan: false })).toContain(
      "indexable_hors_plan",
    );
    expect(
      verdictPublication({ ...base, analyse: a(page({ robots: "noindex" })), dansPlan: true }),
    ).toContain("noindex_dans_plan");
    expect(
      verdictPublication({ ...base, analyse: a(page({ canon: `${H}/fr/blog/autre` })) }),
    ).toContain("canonique_differente");
    expect(
      verdictPublication({ ...base, analyse: a(`<html><head>${LD}</head></html>`) }),
    ).toContain("canonique_absente");
    expect(
      verdictPublication({
        ...base,
        analyse: a(page({ ld: `<script type="application/ld+json">{oups</script>` })),
      }),
    ).toContain("jsonld_illisible");
    expect(verdictPublication({ ...base, analyse: a(page({ ld: "" })) })).toContain(
      "jsonld_absent",
    );
    expect(verdictPublication({ ...base, robotsAttendu: "noindex", analyse: a(page()) })).toContain(
      "robots_inattendu",
    );
    expect(
      verdictPublication({
        ...base,
        robotsAttendu: "index",
        analyse: a(page({ robots: "noindex" })),
        dansPlan: null,
      }),
    ).toContain("robots_inattendu");
  });
  it("plan illisible : aucun défaut inventé", () => {
    expect(
      verdictPublication({
        statut: 200,
        url: URL1,
        analyse: analyserHtml(page(), null),
        dansPlan: null,
      }),
    ).toEqual([]);
  });
});

describe("type déduit du chemin", () => {
  it.each([
    ["/fr/blog/x", "article"],
    ["/fr/actualites/x", "actualite"],
    ["/fr/connaissances/x", "connaissance"],
    ["/fr/guides/x", "guide"],
    ["/fr/faq/x", "qr"],
    ["/fr/equipe/x", "equipe"],
    ["/fr/videos/x", "video"],
    ["/fr/galerie/x", "image_banque"],
  ])("%s → %s", (c, t) => expect(typeDepuisUrl(`${H}${c}`)).toBe(t));
  it("pages hors contenu publié : null", () => {
    expect(typeDepuisUrl(`${H}/fr/tarifs`)).toBeNull();
    expect(typeDepuisUrl(`${H}/fr/faq/feed.xml`)).toBeNull();
    expect(typeDepuisUrl(`${H}/fr/blog`)).toBeNull();
  });
});

describe("tâche", () => {
  it("éteinte : aucune lecture, aucune écriture", async () => {
    const { prisma, upsert } = faux();
    const lire = vi.fn();
    for (const v of [undefined, "1", "TRUE"]) {
      const r = await tacheControlePublication(JOB, {
        prisma,
        lire,
        env: v ? { CONTROLE_PUBLICATION_ENABLED: v } : {},
      });
      expect(r).toEqual({ issue: "saute", motif: "controle_publication_eteint" });
    }
    expect(lire).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });
  it("jamais une URL hors du site (aucune lecture)", async () => {
    const { prisma } = faux();
    const lire = vi.fn();
    const r = await tacheControlePublication(
      { ...JOB, url: "https://autre.example/fr/blog/x" },
      { prisma, lire, env: ENV },
    );
    expect(r).toEqual({ issue: "saute", motif: "url_hors_site" });
    expect(lire).not.toHaveBeenCalled();
  });
  it("page conforme : journal écrit (chemin seulement), pas d'alerte", async () => {
    const { prisma, upsert } = faux();
    const alerter = vi.fn().mockResolvedValue(true);
    const r = await tacheControlePublication(JOB, {
      prisma,
      env: ENV,
      alerter,
      lire: lecteur(page(), plan(URL1)),
    });
    expect(r).toEqual({ issue: "fait", ok: true, defauts: 0, alerte: false });
    expect(alerter).not.toHaveBeenCalled();
    const e = upsert.mock.calls[0]![0] as { where: { key: string }; create: { value: unknown } };
    expect(e.where.key).toBe(CLE_CONFIG_CONTROLE_PUBLICATION);
    expect(CLE_CONFIG_CONTROLE_PUBLICATION).toBe("seo:controle-publication");
    expect(JSON.stringify(e.create.value)).not.toContain("https://");
  });
  it("premier écart : alerte immédiate ; le même chemin n'est pas ré-alerté dans les 24 h", async () => {
    const mem: { value: unknown } = { value: null };
    const upsert = vi.fn(async (a: { update: { value: unknown } }) => {
      mem.value = a.update.value;
      return {};
    });
    const findUnique = vi.fn(async () => (mem.value ? { value: mem.value } : null));
    const prisma = { contentGenConfig: { upsert, findUnique } } as never;
    const alerter = vi.fn().mockResolvedValue(true);
    const deps = {
      prisma,
      env: ENV,
      alerter,
      lire: lecteur(page({ canon: `${H}/fr/blog/autre` }), plan(URL1)),
      maintenant: () => new Date("2026-12-08T10:00:00Z"),
    };
    const a = await tacheControlePublication(JOB, deps);
    expect(a).toMatchObject({ ok: false, alerte: true });
    expect(alerter.mock.calls[0]![0]).toContain("canonique_differente");
    const b = await tacheControlePublication(JOB, deps);
    expect(b).toMatchObject({ ok: false, alerte: false });
    expect(alerter).toHaveBeenCalledTimes(1);
    const c = await tacheControlePublication(JOB, {
      ...deps,
      maintenant: () => new Date("2026-12-09T11:00:00Z"),
    });
    expect(c).toMatchObject({ alerte: true });
    const j = await lireJournal(prisma);
    expect(j?.parType["article"]).toEqual({ controles: 3, ecarts: 3 });
  });
  it("indexable mais absente de son plan : défaut ; réseau coupé : saute, rien d'écrit", async () => {
    const { prisma, upsert } = faux();
    const r = await tacheControlePublication(JOB, {
      prisma,
      env: ENV,
      lire: lecteur(page(), plan(`${H}/fr/blog/un-autre`)),
    });
    expect(r).toMatchObject({ ok: false, defauts: 1 });
    upsert.mockClear();
    const r2 = await tacheControlePublication(JOB, { prisma, env: ENV, lire: async () => null });
    expect(r2).toEqual({ issue: "saute", motif: "page_illisible" });
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe("branchement : chaque publication planifie un contrôle", () => {
  const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  it.each([
    "src/server/content-gen/indexing/enqueue.ts",
    "src/server/equipe/publier.ts",
    "src/server/videos/apres-publication.ts",
    "src/server/epingles/apres-reception.ts",
    "src/server/image-bank/services/image-bank.service.ts",
  ])("%s appelle planifierControlePublication", (f) => {
    expect(lire(f)).toContain("planifierControlePublication(");
  });
  it("le worker de la file est démarré, et l'interrupteur est posable (éteint par défaut)", () => {
    expect(lire("src/server/queue/worker.ts")).toContain("startControlePublicationWorker()");
    expect(lire(".github/workflows/coolify-drapeau.yml")).toContain(
      '"CONTROLE_PUBLICATION_ENABLED"',
    );
    expect(lire("src/server/seo-pilotage/controle-publication/controle.ts")).toContain(
      '=== "true"',
    );
  });
  it("aucune forme de job existante n'est touchée : nouvelle file dédiée", () => {
    const src = lire("src/server/seo-pilotage/controle-publication/types.ts");
    expect(src).toContain('NOM_FILE_CONTROLE_PUBLICATION = "controle-publication"');
  });
});

describe("plans par type : pas de fausse alerte (V5-1 suite)", () => {
  it("une fiche galerie est cherchée dans le plan qui l'annonce vraiment (images-fr.xml)", () => {
    expect(PLANS_PAR_TYPE.image_banque).toEqual(["/sitemaps/images-fr.xml"]);
  });
  it("galerie présente dans images-fr.xml : aucun écart", async () => {
    const url = `${H}/fr/galerie/une-image`;
    const { prisma } = faux();
    const r = await tacheControlePublication(
      { type: "image_banque", url, origine: "test" },
      {
        prisma,
        env: ENV,
        lire: async (u) => {
          if (u === url) return ok(page({ canon: url }));
          if (u.startsWith(`${H}/sitemaps/images-fr.xml`)) return ok(plan(url));
          return null;
        },
      },
    );
    expect(r).toMatchObject({ issue: "fait", ok: true });
  });
  it("une épingle sur une page de ville est trouvée dans le plan de ville (index parcouru)", async () => {
    const url = `${H}/fr/implantations/lyon`;
    const { prisma } = faux();
    const lues: string[] = [];
    const r = await tacheControlePublication(
      { type: "epingle", url, origine: "test" },
      {
        prisma,
        env: ENV,
        lire: async (u) => {
          lues.push(u);
          if (u === url) return ok(page({ canon: url }));
          if (u.startsWith(`${H}/sitemap-index.xml`))
            return ok(
              plan(
                `${H}/sitemap/pages.xml`,
                `${H}/sitemap/villes-aura.xml`,
                `${H}/sitemaps/images-fr.xml`,
              ),
            );
          if (u.startsWith(`${H}/sitemap/villes-aura.xml`)) return ok(plan(url));
          if (u.startsWith(`${H}/sitemap/pages.xml`)) return ok(plan(`${H}/fr/autre`));
          return null;
        },
      },
    );
    expect(r).toMatchObject({ issue: "fait", ok: true });
    expect(lues.some((u) => u.includes("images-fr"))).toBe(false);
  });
  it("plan ISR (qr) : page absente du plan en cache, aucune alerte indexable_hors_plan", async () => {
    const url = `${H}/fr/faq/nouvelle`;
    const { prisma } = faux();
    const alerter = vi.fn().mockResolvedValue(true);
    const lues: string[] = [];
    const r = await tacheControlePublication(
      { type: "qr", url, origine: "test" },
      {
        prisma,
        env: ENV,
        alerter,
        lire: async (u) => {
          lues.push(u);
          if (u === url) return ok(page({ canon: url }));
          return ok(plan(`${H}/fr/faq/ancienne`));
        },
      },
    );
    expect(r).toMatchObject({ issue: "fait", ok: true });
    expect(alerter).not.toHaveBeenCalled();
    expect(lues.some((u) => u.includes("/sitemap/faq.xml"))).toBe(false);
  });
  it("fiche d'équipe : equipe.xml est lu, une fiche absente est un écart", async () => {
    const url = `${H}/fr/equipe/nouvelle`;
    for (const [locs, ok_] of [
      [[url], true],
      [[`${H}/fr/equipe/ancienne`], false],
    ] as const) {
      viderCachePlans();
      const { prisma } = faux();
      const lues: string[] = [];
      const r = await tacheControlePublication(
        { type: "equipe", url, origine: "test" },
        {
          prisma,
          env: ENV,
          alerter: vi.fn().mockResolvedValue(true),
          lire: async (u) => {
            lues.push(u);
            return u === url ? ok(page({ canon: url })) : ok(plan(...locs));
          },
        },
      );
      expect(r).toMatchObject({ issue: "fait", ok: ok_ });
      expect(lues.some((u) => u.startsWith(`${H}/sitemaps/equipe.xml`))).toBe(true);
    }
  });
  it("lot d'épingles : l'index et les plans sont lus une fois, pas une fois par adresse", async () => {
    const { prisma } = faux();
    const urls = [1, 2, 3, 4, 5].map((i) => `${H}/fr/implantations/v${i}`);
    const lues: string[] = [];
    const lire = async (u: string): Promise<ReponseLue | null> => {
      lues.push(u);
      if (urls.includes(u)) return ok(page({ canon: u }));
      if (u.startsWith(`${H}/sitemap-index.xml`)) return ok(plan(`${H}/sitemap/villes.xml`));
      if (u.startsWith(`${H}/sitemap/villes.xml`)) return ok(plan(...urls));
      return null;
    };
    for (const url of urls) {
      const r = await tacheControlePlans(url);
      expect(r).toMatchObject({ issue: "fait", ok: true });
    }
    function tacheControlePlans(url: string) {
      return tacheControlePublication(
        { type: "epingle", url, origine: "test" },
        { prisma, env: ENV, lire },
      );
    }
    expect(lues.filter((u) => u.startsWith(`${H}/sitemap-index.xml`))).toHaveLength(1);
    expect(lues.filter((u) => u.startsWith(`${H}/sitemap/villes.xml`))).toHaveLength(1);
  });
  it("absente d'un plan lu en cache : relecture fraîche avant de conclure (page publiée entre-temps)", async () => {
    const { prisma } = faux();
    const nouvelle = `${H}/fr/blog/nouvelle`;
    let publie = false;
    const lire = async (u: string): Promise<ReponseLue | null> => {
      if (u === URL1 || u === nouvelle) return ok(page({ canon: u }));
      if (
        u.split("?")[0]!.endsWith("/sitemap-blog.xml") ||
        u.split("?")[0]!.endsWith("-evergreen.xml")
      )
        return ok(plan(URL1, ...(publie ? [nouvelle] : [])));
      return null;
    };
    await tacheControlePublication(JOB, { prisma, env: ENV, lire });
    publie = true;
    const r = await tacheControlePublication(
      { type: "article", url: nouvelle, origine: "test" },
      { prisma, env: ENV, lire },
    );
    expect(r).toMatchObject({ issue: "fait", ok: true });
  });
  it("index illisible : plan indisponible, jamais une alerte", async () => {
    const url = `${H}/fr/implantations/lyon`;
    const { prisma } = faux();
    const alerter = vi.fn().mockResolvedValue(true);
    const r = await tacheControlePublication(
      { type: "epingle", url, origine: "test" },
      {
        prisma,
        env: ENV,
        alerter,
        lire: async (u) => (u === url ? ok(page({ canon: url })) : null),
      },
    );
    expect(r).toMatchObject({ issue: "fait", ok: true });
    expect(alerter).not.toHaveBeenCalled();
  });
  it("les plans sont lus avec un paramètre unique : le cache Cloudflare est contourné", async () => {
    const { prisma } = faux();
    const lues: string[] = [];
    await tacheControlePublication(JOB, {
      prisma,
      env: ENV,
      lire: async (u) => {
        lues.push(u);
        return u === URL1 ? ok(page()) : ok(plan(URL1));
      },
    });
    const plans = lues.filter((u) => u.includes(".xml"));
    expect(plans.length).toBeGreaterThan(0);
    for (const u of plans) expect(u).toMatch(/\?controle=[a-z0-9]+$/);
  });
});

describe("plafond global d'alertes par passage (V5-1 R4)", () => {
  function banc() {
    const mem: { value: unknown } = { value: null };
    const upsert = vi.fn(async (a: { update: { value: unknown } }) => {
      mem.value = a.update.value;
      return {};
    });
    const findUnique = vi.fn(async () => (mem.value ? { value: mem.value } : null));
    const alerter = vi.fn().mockResolvedValue(true);
    const lire = async (u: string): Promise<ReponseLue | null> =>
      u.split("?")[0]!.endsWith(".xml") ? ok(plan()) : ok(page({ canon: `${H}/fr/blog/ailleurs` }));
    return {
      alerter,
      deps: (maintenant: string) => ({
        prisma: { contentGenConfig: { upsert, findUnique } } as never,
        env: ENV,
        alerter,
        lire,
        maintenant: () => new Date(maintenant),
      }),
    };
  }
  const job = (i: number): ControlePublicationJobData => ({
    type: "video",
    url: `${H}/fr/videos/v-${i}`,
    origine: "test",
    robotsAttendu: "noindex",
  });

  it("au plus 10 alertes détaillées, puis UNE ligne de synthèse « N autres écarts »", async () => {
    const { alerter, deps } = banc();
    for (let i = 0; i < 14; i++)
      await tacheControlePublication(job(i), deps("2026-12-08T10:00:00Z"));
    // 10 détaillées + 1 synthèse (au premier écart au-delà du plafond) ; les suivants se taisent.
    expect(alerter).toHaveBeenCalledTimes(11);
    const messages = alerter.mock.calls.map((c) => String(c[0]));
    expect(messages.slice(0, 10).every((m) => m.includes("/fr/videos/"))).toBe(true);
    expect(messages[10]).toMatch(/1 autre écart au-delà de 10 alertes/);
  });

  it("le plafond est remis à zéro au passage suivant (fenêtre de 10 minutes)", async () => {
    const { alerter, deps } = banc();
    for (let i = 0; i < 12; i++)
      await tacheControlePublication(job(i), deps("2026-12-08T10:00:00Z"));
    const avant = alerter.mock.calls.length;
    const r = await tacheControlePublication(job(50), deps("2026-12-08T10:11:00Z"));
    expect(r).toMatchObject({ alerte: true });
    expect(alerter.mock.calls.length).toBe(avant + 1);
    expect(String(alerter.mock.calls[avant]![0])).toContain("/fr/videos/v-50");
  });
});
