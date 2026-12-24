/**
 * Page N du blog v2027 (« le folio ») : un seul H1 qui porte le numéro, pagination numérotée (première, dernière,
 * voisines), page 1 liée à l'adresse du hub, recherche vers /fr/recherche, illustrations jamais deux fois de suite,
 * titre et description propres à chaque numéro.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const RUBRIQUES = ["blog-audits-ia", "blog-audits-ia", "blog-formations-ia", "blog-formations-ia"];
const articles = Array.from({ length: 200 }, (_, i) => ({
  slug: `article-${i}`,
  title: `Article ${i}`,
  excerpt: "Résumé",
  publishedAt: new Date("2026-12-01T00:00:00Z").toISOString(),
  updatedAt: new Date("2026-12-01T00:00:00Z").toISOString(),
  readingTime: "5 min",
  categorySlug: RUBRIQUES[i % RUBRIQUES.length],
}));

vi.mock("@/server/content-gen/blog/loader", () => ({
  loadBlogIndexForView: vi.fn(async () => articles),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a>,
}));
vi.mock("@/components/pages-2027/socle/CadrePage2027", () => ({
  CadrePage2027: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/pages-2027/socle/FeuillePages2027", () => ({
  FeuillePage2027: () => null,
  FeuillePages2027: () => null,
}));

import { CorpsBlogPage2027 } from "../Corps";
import { descriptionPageBlog2027, titrePageBlog2027 } from "../meta-2027";
import { scenesVariees } from "../scenes-variees";

async function rendre(page: number) {
  return renderToStaticMarkup(await CorpsBlogPage2027({ page }));
}
const nav = (html: string) => html.match(/<nav class="bp-pages"[\s\S]*?<\/nav>/)?.[0] ?? "";

afterEach(() => vi.unstubAllEnvs());

describe("blog v2027, page N", () => {
  it("un seul H1, qui porte le numéro de page ; réponse courte de 30 à 45 mots", async () => {
    const html = await rendre(5);
    const h1 = html.match(/<h1[\s\S]*?<\/h1>/g) ?? [];
    expect(h1).toHaveLength(1);
    expect(h1[0]?.replace(/<[^>]+>/g, "")).toBe("Le blog de l’IA en entreprise, page 5");
    const bref = html.match(/data-en-bref="true">([^<]+)</)?.[1] ?? "";
    expect(bref).toContain("Page 5 du blog d’Axion-IA.com");
    expect(bref).toContain("articles 81 à 100 sur 200");
    const mots = bref.trim().split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(30);
    expect(mots).toBeLessThanOrEqual(45);
  });

  it("page au-delà du total, au build stub : aucune fourchette d'articles sans carte", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    const html = await rendre(11);
    expect(html).toContain("Les articles de cette page arrivent bientôt.");
    expect(html).not.toMatch(/articles \d+ à \d+/);
    expect(html).toContain("Page 11 du blog d’Axion-IA.com : les articles, du plus récent");
  });

  it("pagination numérotée : première (adresse du hub), dernière, voisines, page courante marquée", async () => {
    const n = nav(await rendre(5));
    expect(n).toContain('aria-label="Pagination des articles"');
    expect(n).toContain('href="/fr/blog"');
    expect(n).not.toContain('href="/fr/blog/page/1"');
    expect(n).toContain('href="/fr/blog/page/4"');
    expect(n).toContain('aria-current="page"');
    expect(n).toContain('href="/fr/blog/page/6"');
    expect(n).toContain('href="/fr/blog/page/10"');
    expect(n).toContain("…");
    expect(n).toContain('rel="prev"');
    expect(n).toContain('rel="next"');
  });

  it("page 2 : le précédent est le hub ; dernière page : pas de suivant", async () => {
    const deux = await rendre(2);
    expect(deux).toContain('<link rel="prev" href="/fr/blog"/>');
    expect(deux).toContain('<link rel="next" href="/fr/blog/page/3"/>');
    const fin = await rendre(10);
    expect(nav(fin)).not.toContain('rel="next"');
    expect(fin).not.toContain('<link rel="next"');
  });

  it("les 20 articles de la page sont tous liés, chacun une fois dans un titre", async () => {
    const html = await rendre(3);
    for (let i = 40; i < 60; i++) expect(html).toContain(`href="/fr/blog/article-${i}"`);
    expect(html).not.toContain('href="/fr/blog/article-39"');
    expect(html).not.toContain('href="/fr/blog/article-60"');
  });

  it("formulaire de recherche vers /fr/recherche, champ q, étiqueté", async () => {
    const html = await rendre(2);
    expect(html).toContain('action="/fr/recherche"');
    expect(html).toContain('name="q"');
    expect(html).toContain('for="bp-q"');
  });

  it("illustrations : jamais la même deux fois de suite", async () => {
    const html = await rendre(2);
    const scenes = [...html.matchAll(/<img[^>]*scene-([a-z_]+)\.svg/g)].map((m) => m[1]);
    expect(scenes).toHaveLength(20);
    scenes.forEach((s, i) => {
      if (i > 0) expect(s, `rang ${i}`).not.toBe(scenes[i - 1]);
    });
  });

  it("scenesVariees : un article avec photo ne reçoit pas d'illustration, et ne casse pas la suite", () => {
    const r = scenesVariees([
      { categorySlug: "blog-audits-ia" },
      { categorySlug: "blog-audits-ia", photo: {} },
      { categorySlug: "blog-audits-ia" },
      { categorySlug: null },
      { categorySlug: "inconnue" },
    ]);
    expect(r[0]).toBe("audit");
    expect(r[1]).toBeNull();
    expect(r[2]).toBe("audit");
    expect(r[3]).not.toBe(r[2]);
    expect(r[4]).not.toBe(r[3]);
  });

  it("titre et description portent le numéro et tiennent dans les bornes", () => {
    for (const p of [2, 15]) {
      expect(titrePageBlog2027(p)).toContain(`page ${p}`);
      expect(`${titrePageBlog2027(p)} · Axion-IA.com`.length).toBeLessThanOrEqual(60);
      const d = descriptionPageBlog2027(p);
      expect(d).toContain(`Page ${p}`);
      expect(d.length).toBeGreaterThanOrEqual(120);
      expect(d.length).toBeLessThanOrEqual(150);
    }
  });

  it("titres d'articles : « : » et « ? » collés au mot qui précède, données structurées inchangées", async () => {
    const avant = articles[21]!.title;
    articles[21]!.title = "Coaching IA : par où commencer ?";
    try {
      const html = await rendre(2);
      expect(html).toContain("Coaching IA\u00a0: par où commencer\u202f?</a>");
      expect(html).toContain('"name":"Coaching IA : par où commencer ?"');
    } finally {
      articles[21]!.title = avant;
    }
  });

  it("numéro hors bornes : 404", async () => {
    await expect(CorpsBlogPage2027({ page: 11 })).rejects.toThrow(/404|NOT_FOUND/);
  });

  it("feuille : rang de 14 px, titre de tête sur deux lignes sans jambages coupés", () => {
    const css = readFileSync(
      resolve(__dirname, "../../../../../../../../public/refonte/pages/blog-page.css"),
      "utf8",
    );
    expect(css).not.toContain("0.8125rem");
    expect(css).toMatch(/-webkit-line-clamp: 2;[^}]*padding-bottom: 0\.1em;/);
  });

  it("à 320 px, un mot long de la rubrique ou du titre n'élargit pas la carte", () => {
    const css = readFileSync(resolve(process.cwd(), "public/refonte/pages/blog-page.css"), "utf8");
    expect(css).toMatch(/\.bp-card \.b-txt \{\s*min-width: 0;/);
    expect(css).toMatch(
      /\.bp-card \.b-kick,\s*\.p27 \.bgp\.bp \.bp-card \.b-ct \{\s*overflow-wrap: anywhere;/,
    );
  });
});
