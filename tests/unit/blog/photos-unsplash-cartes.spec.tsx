/**
 * F122 (19/12/2026) — retour des photos Unsplash dans les nouveaux articles : affichage.
 * Cartes avec et sans photo, crédit en texte simple (jamais de lien dans la carte déjà
 * cliquable), photo servie depuis l'URL Unsplash avec une largeur adaptée.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={String(p.src)}
      alt={String(p.alt)}
      data-unoptimized={String(p.unoptimized)}
      loading={p.loading as "lazy" | "eager"}
    />
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (p: { href: string; children?: unknown; className?: string }) => (
    <a href={p.href} className={p.className}>
      {p.children as never}
    </a>
  ),
}));
vi.mock("next/link", () => ({
  default: (p: { href: string; children?: unknown }) => <a href={p.href}>{p.children as never}</a>,
}));

import { BlogArticleCard, type BlogCardPost } from "@/components/blog/BlogArticleCard";
import {
  creditPhotoComplet,
  estUrlPhotoUnsplash,
  photoAffichable,
  urlUnsplashLargeur,
} from "@/lib/images/photo-unsplash";
import { CarteArticle, photoDeCarte } from "../../../src/app/[locale]/blog/_v2027/commun";

const PHOTO = "https://images.unsplash.com/photo-1523?ixid=1&w=1080&auto=format";
const POST: BlogCardPost = {
  slug: "a",
  title: "Automatiser ses process en PME",
  excerpt: "Résumé.",
  publishedAt: "2026-12-01",
  updatedAt: null,
  readingTime: "6 min",
  author: "Manon",
  category: "Audit IA",
  categorySlug: "blog-audits-ia",
  featuredImage: PHOTO,
  featuredImageAlt: "Bureau lumineux avec un ordinateur",
  photographerName: "Jane Doe",
  photographerUrl: "https://unsplash.com/@jane",
};

describe("photo-unsplash : règles pures", () => {
  it("n'admet que images.unsplash.com en https", () => {
    expect(estUrlPhotoUnsplash(PHOTO)).toBe(true);
    for (const u of [
      "http://images.unsplash.com/photo-1",
      "https://images.unsplash.com.evil.test/photo-1",
      "https://plus.unsplash.com/premium_photo-1",
      "/image-bank/x.webp",
      "",
      null,
    ]) {
      expect(estUrlPhotoUnsplash(u)).toBe(false);
    }
  });
  it("crédit complet = nom + page https du photographe sur unsplash.com", () => {
    expect(creditPhotoComplet({ nom: "Jane", url: "https://unsplash.com/@jane" })).toBe(true);
    expect(creditPhotoComplet({ nom: "Jane", url: "https://evil.test/@jane" })).toBe(false);
    expect(creditPhotoComplet({ nom: " ", url: "https://unsplash.com/@jane" })).toBe(false);
    expect(creditPhotoComplet(null)).toBe(false);
  });
  it("largeur adaptée DANS l'URL Unsplash, hôte inchangé, auto=format retiré", () => {
    const u = new URL(urlUnsplashLargeur(PHOTO, 640));
    expect(u.hostname).toBe("images.unsplash.com");
    expect(u.searchParams.get("w")).toBe("640");
    expect(u.searchParams.get("auto")).toBeNull();
    expect(u.searchParams.get("ixid")).toBe("1");
    expect(urlUnsplashLargeur("/api/og/article/x", 640)).toBe("/api/og/article/x");
  });
  it("une photo n'est affichable sur une carte qu'avec son crédit", () => {
    expect(photoAffichable(PHOTO, { nom: "Jane", url: "https://unsplash.com/@jane" })).toBe(true);
    expect(photoAffichable(PHOTO, { nom: "Jane", url: null })).toBe(false);
    expect(
      photoAffichable("/image-bank/x.webp", { nom: "Jane", url: "https://unsplash.com/@j" }),
    ).toBe(false);
  });
});

describe("BlogArticleCard : photo si featuredImage, sinon illustration", () => {
  it("avec photo créditée : servie depuis Unsplash, sans /_next/image, crédit en texte simple", () => {
    const html = renderToStaticMarkup(<BlogArticleCard post={POST} locale="fr" />);
    expect(html).toContain('src="https://images.unsplash.com/photo-1523?');
    expect(html).toContain("w=800");
    expect(html).not.toContain("/_next/image");
    expect(html).toContain('data-unoptimized="true"');
    expect(html).toContain("Photo : Jane Doe sur Unsplash");
    expect(html).not.toContain("/api/og/article/");
    // Un seul lien (la carte) : aucun lien imbriqué pour le crédit.
    expect((html.match(/<a\b/g) ?? []).length).toBe(1);
    expect(html).not.toContain("unsplash.com/@jane");
  });
  it("alt anglais du fournisseur : alt français de repli", () => {
    const html = renderToStaticMarkup(
      <BlogArticleCard
        post={{ ...POST, featuredImageAlt: "a man sitting at a desk with a laptop" }}
        locale="fr"
      />,
    );
    expect(html).not.toContain("a man sitting");
    expect(html).toContain("Illustration : Automatiser ses process en PME");
  });
  it("sans photo : l'illustration de rubrique, aucun crédit", () => {
    const html = renderToStaticMarkup(
      <BlogArticleCard post={{ ...POST, featuredImage: null }} locale="fr" />,
    );
    expect(html).toContain("/api/og/article/");
    expect(html).not.toContain("Unsplash");
  });
  it("photo Unsplash SANS crédit : illustration (jamais une photo non créditée)", () => {
    const html = renderToStaticMarkup(
      <BlogArticleCard
        post={{ ...POST, photographerName: null, photographerUrl: null }}
        locale="fr"
      />,
    );
    expect(html).toContain("/api/og/article/");
    expect(html).not.toContain("images.unsplash.com");
  });
});

describe("blog v2027 : CarteArticle avec et sans photo", () => {
  const base = {
    slug: "a",
    titre: "Un titre",
    chapo: "Chapo",
    publieLe: "2026-12-01",
    lecture: "5 min",
    categorySlug: "blog-audits-ia",
  };
  it("avec photo : URL Unsplash, crédit texte simple hors du lien d'image", () => {
    const photo = photoDeCarte(
      PHOTO,
      "Bureau lumineux",
      "Un titre",
      "Jane Doe",
      "https://unsplash.com/@jane",
    );
    expect(photo).toBeDefined();
    const html = renderToStaticMarkup(<CarteArticle a={{ ...base, photo }} />);
    expect(html).toContain("https://images.unsplash.com/photo-1523?");
    expect(html).toContain("Photo : Jane Doe sur Unsplash");
    expect(html).not.toContain("/api/og/article/");
    expect(html).not.toContain("unsplash.com/@jane");
  });
  it("sans photo : illustration de rubrique", () => {
    const html = renderToStaticMarkup(<CarteArticle a={base} />);
    expect(html).toContain("/api/og/article/");
    expect(html).not.toContain("Unsplash");
  });
  it("photoDeCarte : sans crédit ou sans image → undefined", () => {
    expect(photoDeCarte(PHOTO, "x", "t", null, null)).toBeUndefined();
    expect(photoDeCarte(null, null, "t", "Jane", "https://unsplash.com/@j")).toBeUndefined();
  });
});
