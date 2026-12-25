/**
 * F122b — toute photo Unsplash montrée sur une page publique est chargée directement depuis
 * images.unsplash.com (jamais /_next/image) ET porte le crédit du photographe ; sinon l'illustration.
 * Page d'article servie (CorpsArticle2027), cartes, gabarits ; image non Unsplash inchangée.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={String(p.src)}
      alt={String(p.alt)}
      data-unoptimized={String(p.unoptimized)}
      data-fill={String(p.fill)}
    />
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (p: { href: string; children?: ReactNode; className?: string }) => (
    <a href={p.href} className={p.className}>
      {p.children}
    </a>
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
vi.mock("@/components/pages-2027/socle/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/pages-2027/socle/Section", () => ({ Section: () => null }));
vi.mock("@/components/pages-2027/socle/Titre", () => ({ Titre: () => <h1>t</h1> }));
vi.mock("../../../src/app/[locale]/blog/_v2027/commun", async (orig) => {
  const m = (await orig()) as Record<string, unknown>;
  return { ...m, Feuille2027: () => null, AppelFinal2027: () => null };
});

import { PhotoArticle } from "@/components/article-v2/PhotoArticle";
import { CategoryArticleCard } from "@/components/blog/CategoryArticleCard";
import { ArticleCard } from "@/components/marketing/ArticleCard";
import {
  CorpsArticle2027,
  type PropsArticle2027,
} from "../../../src/app/[locale]/blog/_v2027/CorpsArticle";

const PHOTO = "https://images.unsplash.com/photo-1523?ixid=1&w=1080&auto=format";
const LOCALE = "/images/blog/ancienne.jpg";

const ARTICLE: PropsArticle2027 = {
  titre: "Un titre",
  chapo: "Chapo",
  categorySlug: "blog-audits-ia",
  categorie: "Audit IA",
  publieLe: "2026-12-01",
  majLe: null,
  lecture: "5 min",
  auteur: { nom: "A B", href: "/equipe/a", role: "Fondateur", avatarUrl: "/a.png" },
  html: "<p>x</p>",
  sommaire: [],
  essentiel: null,
  faqNode: null,
  photo: {
    src: PHOTO,
    alt: "Bureau lumineux",
    photographerName: "Jane Doe",
    photographerUrl: "https://unsplash.com/@jane",
  },
  jsonLd: [],
  fil: [],
  sources: [],
  sourcesVerifiees: null,
  voisins: { prev: null, next: null },
  lies: [],
  markdown: null,
  complements: null,
  fin: null,
};

describe("CorpsArticle2027 (page d'article servie)", () => {
  it("photo Unsplash créditée : chargement direct, sans /_next/image, crédit avec liens", () => {
    const html = renderToStaticMarkup(<CorpsArticle2027 {...ARTICLE} />);
    expect(html).toContain('src="https://images.unsplash.com/photo-1523?');
    expect(html).toContain("w=1200");
    expect(html).not.toContain("/_next/image");
    expect(html).toContain('data-unoptimized="true"');
    expect(html).toContain('href="https://unsplash.com/@jane');
    expect(html).toContain("Jane Doe");
    expect(html).not.toContain("/api/og/article/");
  });
  it("photo Unsplash sans photographe : illustration de rubrique", () => {
    const html = renderToStaticMarkup(
      <CorpsArticle2027 {...ARTICLE} photo={{ src: PHOTO, alt: "x", photographerName: null }} />,
    );
    expect(html).toContain("/refonte/pages/blog/scene-");
    expect(html).not.toContain("images.unsplash.com");
  });
  it("image non Unsplash : comportement inchangé (pas d'unoptimized, pas de crédit)", () => {
    const html = renderToStaticMarkup(
      <CorpsArticle2027 {...ARTICLE} photo={{ src: LOCALE, alt: "x" }} />,
    );
    expect(html).toContain(`src="${LOCALE}"`);
    expect(html).not.toContain('data-unoptimized="true"');
    expect(html).not.toContain("Unsplash");
  });
});

describe("cartes (CategoryArticleCard, ArticleCard)", () => {
  const props = { href: "/blog/a", title: "T", excerpt: "E", imageUrl: PHOTO, imageAlt: "alt" };
  for (const [nom, Carte] of [
    ["CategoryArticleCard", CategoryArticleCard],
    ["ArticleCard", ArticleCard],
  ] as const) {
    it(`${nom} : photo créditée, directe, crédit en texte simple`, () => {
      const html = renderToStaticMarkup(
        <Carte
          {...props}
          photographerName="Jane Doe"
          photographerUrl="https://unsplash.com/@jane"
        />,
      );
      expect(html).toContain('src="https://images.unsplash.com/photo-1523?');
      expect(html).not.toContain("/_next/image");
      expect(html).toContain('data-unoptimized="true"');
      expect(html).toContain("Photo : Jane Doe sur Unsplash");
      expect(html).not.toContain("unsplash.com/@");
    });
    it(`${nom} : sans nom de photographe, illustration`, () => {
      const html = renderToStaticMarkup(<Carte {...props} />);
      expect(html).toContain("/api/og/article/");
      expect(html).not.toContain("images.unsplash.com");
    });
    it(`${nom} : image non Unsplash inchangée`, () => {
      const html = renderToStaticMarkup(<Carte {...props} imageUrl={LOCALE} />);
      expect(html).toContain(`src="${LOCALE}"`);
      expect(html).not.toContain('data-unoptimized="true"');
    });
  }
});

describe("gabarits (PhotoArticle) et guides", () => {
  it("photo Unsplash sans crédit : illustration", () => {
    const html = renderToStaticMarkup(<PhotoArticle src={PHOTO} alt="x" titre="T" />);
    expect(html).toContain("/api/og/article/");
    expect(html).not.toContain("images.unsplash.com");
  });
  it("photo Unsplash créditée : directe, crédit avec liens", () => {
    const html = renderToStaticMarkup(
      <PhotoArticle
        src={PHOTO}
        alt="x"
        titre="T"
        photographerName="Jane Doe"
        photographerUrl="https://unsplash.com/@jane"
      />,
    );
    expect(html).toContain("images.unsplash.com");
    expect(html).not.toContain("/_next/image");
    expect(html).toContain('href="https://unsplash.com/@jane');
  });
  it("image locale : inchangée", () => {
    const html = renderToStaticMarkup(<PhotoArticle src={LOCALE} alt="x" titre="T" />);
    expect(html).toContain(`src="${LOCALE}"`);
    expect(html).not.toContain('data-unoptimized="true"');
  });
});
