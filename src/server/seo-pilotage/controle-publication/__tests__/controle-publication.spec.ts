import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { analyserHtml, normaliserUrl, verdictPublication } from "../analyse";
import { lireJournal, tacheControlePublication, type ReponseLue } from "../controle";
import { typeDepuisUrl } from "../planifier";
import { CLE_CONFIG_CONTROLE_PUBLICATION, type ControlePublicationJobData } from "../types";

const H = "https://axion-ia.com";
const URL1 = `${H}/fr/blog/mon-article`;
const LD = `<script type="application/ld+json">{"@type":"Article"}</script>`;
const page = (o: { robots?: string; canon?: string; ld?: string } = {}) =>
  `<html><head>${o.robots ? `<meta name="robots" content="${o.robots}">` : ""}<link rel="canonical" href="${o.canon ?? URL1}">${o.ld ?? LD}</head><body></body></html>`;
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
    if (u.endsWith(".xml"))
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
