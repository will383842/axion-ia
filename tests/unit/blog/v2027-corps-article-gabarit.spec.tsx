/**
 * C30 — CorpsArticle2027 porte le gabarit détecté : data-gabarit, pastille, JSON-LD propre
 * (HowTo du guide une seule fois, ItemList du comparatif). Sans gabarit : rendu d'avant.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const graphes: Array<ReadonlyArray<Record<string, unknown>>> = [];

vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(p.src)} alt={String(p.alt)} />
  ),
}));
vi.mock("next/link", () => ({
  default: (p: { href: string; children?: ReactNode }) => <a href={p.href}>{p.children}</a>,
}));
vi.mock("@/components/content-gen/ArticleSources", () => ({ ArticleSources: () => null }));
vi.mock("@/components/content-gen/ArticleTransparencyBlock", () => ({
  ArticleTransparencyBlock: () => null,
}));
vi.mock("@/components/pages-2027/socle/CadrePage2027", () => ({
  CadrePage2027: (p: { children?: ReactNode }) => <div>{p.children}</div>,
}));
vi.mock("@/components/pages-2027/socle/FilAriane", () => ({ FilAriane: () => null }));
vi.mock("@/components/pages-2027/socle/JsonLd", () => ({
  JsonLd: (p: { graphe: ReadonlyArray<Record<string, unknown>> }) => {
    graphes.push(p.graphe);
    return null;
  },
}));
vi.mock("@/components/pages-2027/socle/Section", () => ({ Section: () => null }));
vi.mock("@/components/pages-2027/socle/Titre", () => ({ Titre: () => <h1>t</h1> }));
vi.mock("../../../src/app/[locale]/blog/_v2027/commun", async (orig) => {
  const m = (await orig()) as Record<string, unknown>;
  return { ...m, Feuille2027: () => null, AppelFinal2027: () => null };
});

import {
  CorpsArticle2027,
  type PropsArticle2027,
} from "../../../src/app/[locale]/blog/_v2027/CorpsArticle";
import { jsonLdDuGabarit2027 } from "../../../src/app/[locale]/blog/_v2027/gabarit-presentation";

const URL_PAGE = "https://axion-ia.com/fr/blog/x";
const BASE: PropsArticle2027 = {
  titre: "Make ou Zapier : lequel choisir ?",
  chapo: "Chapo",
  categorySlug: "blog-audits-ia",
  categorie: "Audit IA",
  publieLe: "2026-12-01",
  majLe: null,
  lecture: "5 min",
  auteur: { nom: "A B", href: "/equipe/a", role: "Fondateur", avatarUrl: "/a.png" },
  html: "<p>corps</p>",
  sommaire: [],
  essentiel: null,
  photo: null,
  jsonLd: [{ "@type": "BlogPosting" }],
  fil: [],
  sources: [],
  sourcesVerifiees: null,
  voisins: { prev: null, next: null },
  lies: [],
  markdown: null,
  complements: null,
  fin: null,
};

const HTML_COMPARATIF =
  "<h2>Le tableau</h2><table><thead><tr><th>Critère</th><th>Make</th><th>Zapier</th></tr></thead>" +
  "<tbody><tr><td>Prix</td><td>Bas</td><td>Moyen</td></tr></tbody></table><h2>Quand choisir</h2><p>x</p>";
const HTML_GUIDE =
  "<h2>Étape 1 : préparer</h2><p>a</p><h2>Étape 2 : brancher</h2><p>b</p><h2>Étape 3 : tester</h2><p>c</p>";

const types = () => graphes.flat().map((n) => n["@type"]);

describe("CorpsArticle2027 : gabarit", () => {
  beforeEach(() => {
    graphes.length = 0;
  });

  it("sans gabarit (drapeau éteint) : pas de data-gabarit ni de pastille", () => {
    const h = renderToStaticMarkup(<CorpsArticle2027 {...BASE} html={HTML_COMPARATIF} />);
    expect(h).not.toContain("data-gabarit");
    expect(h).not.toContain("data-pastille-gabarit");
    expect(types()).toEqual(["BlogPosting", "BreadcrumbList"]);
  });

  it("comparatif : data-gabarit, pastille et un ItemList", () => {
    const jsonLdGabarit = jsonLdDuGabarit2027("comparatif", {
      html: HTML_COMPARATIF,
      titre: BASE.titre,
      pageUrl: URL_PAGE,
      categorySlug: BASE.categorySlug,
    });
    const h = renderToStaticMarkup(
      <CorpsArticle2027
        {...BASE}
        html={HTML_COMPARATIF}
        gabarit="comparatif"
        jsonLdGabarit={jsonLdGabarit}
      />,
    );
    expect(h).toContain('data-gabarit="comparatif"');
    expect(h).toContain("Comparatif");
    expect(types().filter((t) => t === "ItemList")).toHaveLength(1);
    expect(types().filter((t) => t === "BlogPosting")).toHaveLength(1);
    expect(types().filter((t) => t === "BreadcrumbList")).toHaveLength(1);
  });

  it("cas : pastille « Démarche concrète », jamais « Cas client » (aucun client réel)", () => {
    const h = renderToStaticMarkup(
      <CorpsArticle2027 {...BASE} html={HTML_COMPARATIF} gabarit="cas" />,
    );
    expect(h).toContain('data-gabarit="cas"');
    expect(h).toContain("Démarche concrète");
    expect(h).not.toContain("Cas client");
  });

  it("mention IA : « contrôlé avant publication », jamais « relu » (rien n'atteste une relecture humaine)", () => {
    const h = renderToStaticMarkup(<CorpsArticle2027 {...BASE} html={HTML_COMPARATIF} />);
    expect(h).toContain("puis contrôlé avant publication");
    expect(h).not.toMatch(/relu avant publication/);
  });

  it("guide : un seul HowTo", () => {
    const jsonLdGabarit = jsonLdDuGabarit2027("guide", {
      html: HTML_GUIDE,
      titre: "Brancher Make en 3 étapes",
      pageUrl: URL_PAGE,
      categorySlug: null,
    });
    renderToStaticMarkup(
      <CorpsArticle2027
        {...BASE}
        html={HTML_GUIDE}
        gabarit="guide"
        jsonLdGabarit={jsonLdGabarit}
      />,
    );
    expect(types().filter((t) => t === "HowTo")).toHaveLength(1);
    expect(types().filter((t) => t === "BlogPosting")).toHaveLength(1);
  });

  it("analyse : data-gabarit sans pastille ni JSON-LD en plus", () => {
    expect(
      jsonLdDuGabarit2027("analyse", {
        html: "<p>x</p>",
        titre: "t",
        pageUrl: URL_PAGE,
        categorySlug: null,
      }),
    ).toEqual([]);
    const h = renderToStaticMarkup(<CorpsArticle2027 {...BASE} gabarit="analyse" />);
    expect(h).toContain('data-gabarit="analyse"');
    expect(h).not.toContain("data-pastille-gabarit");
  });
});
