/** R5 : avec l'interrupteur, chaque article partage SA carte, jamais Unsplash ni WebP. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { resoudreImagePartageArticle } from "@/lib/seo/og-image-article";
import { RUBRIQUES_ARTICLES } from "@/lib/seo/titre-article-par-chemin";

const ORIGINE = "https://axion-ia.com";
const HERO = {
  featuredImage: "https://images.unsplash.com/photo-123?w=1080&h=720",
  photographerName: "Ada Martin",
  photographerUrl: "https://unsplash.com/@ada",
  categorySlug: "blog-formations-ia",
};

afterEach(() => vi.unstubAllEnvs());

describe("image de partage propre à chaque article (OG_ARTICLE_CARTE_ENABLED)", () => {
  it("éteint : la photo de l'article reste l'image de partage", () => {
    expect(resoudreImagePartageArticle(HERO, ORIGINE).ogImage).toContain("images.unsplash.com");
  });

  it("allumé : aucune image imposée, la page prend sa propre carte", () => {
    vi.stubEnv("OG_ARTICLE_CARTE_ENABLED", "true");
    expect(resoudreImagePartageArticle(HERO, ORIGINE)).toEqual({});
    expect(resoudreImagePartageArticle({}, ORIGINE)).toEqual({});
  });

  it.each([
    "https://images.unsplash.com/photo-9.jpg",
    "/og/choix.webp",
    "https://autre-site.fr/image.png",
  ])("allumé : la saisie de console %s ne passe pas", (ogImage) => {
    vi.stubEnv("OG_ARTICLE_CARTE_ENABLED", "true");
    expect(resoudreImagePartageArticle({ ogImage }, ORIGINE)).toEqual({});
  });

  it("allumé : une saisie de console PNG ou JPEG de notre domaine reste prioritaire", () => {
    vi.stubEnv("OG_ARTICLE_CARTE_ENABLED", "true");
    expect(resoudreImagePartageArticle({ ogImage: "/og/choix.png" }, ORIGINE).ogImage).toBe(
      `${ORIGINE}/og/choix.png`,
    );
  });

  it("les actualités ont aussi une carte à leur titre", () => {
    expect(RUBRIQUES_ARTICLES).toContain("actualites");
  });
});
