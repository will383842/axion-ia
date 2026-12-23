/**
 * Le champ « URL de l'image OG » de la console doit DÉCIDER de l'aperçu.
 *
 * 🔴 CE QUE CETTE GARDE EMPÊCHE DE REVENIR — recensement OG du 2026-08-17.
 *
 * `BlogForm.tsx` propose un champ « URL de l'image OG » depuis toujours. Il
 * s'enregistre bien dans `article_translations.og_image`. Et **aucune page ne
 * lisait cette colonne** : `/blog/[slug]` prenait la hero, `/actualites/[slug]`
 * ne la lisait que pour le JSON-LD. On pouvait donc remplir le champ,
 * enregistrer, voir « enregistré », et l'aperçu LinkedIn ne changeait pas.
 *
 * 🔑 Un formulaire qui accepte une valeur sans effet est pire qu'un formulaire
 * qui ne la propose pas : il fait croire que la décision a été prise.
 *
 * Le premier cas de test ci-dessous est exactement celui qui échouait avant.
 */

import { describe, it, expect } from "vitest";

import { resoudreImagePartageArticle } from "@/lib/seo/og-image-article";

const ORIGINE = "https://axion-ia.com";

describe("image de partage d'un article", () => {
  it("la surcharge saisie en console l'emporte sur la hero", () => {
    const fragment = resoudreImagePartageArticle(
      {
        ogImage: "https://axion-ia.com/og/mon-choix.png",
        featuredImage: "https://images.unsplash.com/photo-123?w=1080",
      },
      ORIGINE,
    );

    expect(fragment.ogImage).toBe("https://axion-ia.com/og/mon-choix.png");
  });

  it("sans surcharge, une photo Unsplash au crédit complet devient l'image de partage (F148, D1)", () => {
    const fragment = resoudreImagePartageArticle(
      {
        ogImage: null,
        featuredImage: "https://images.unsplash.com/photo-123?w=1080&auto=format",
        photographerName: "Ada Martin",
        photographerUrl: "https://unsplash.com/@ada",
        categorySlug: "blog-formations-ia",
      },
      ORIGINE,
    );

    expect(fragment.ogImage).toContain("https://images.unsplash.com/photo-123");
    expect(fragment.ogImage).toContain("w=1200");
    // Dimensions inconnues : aucune n'est déclarée plutôt qu'inventée.
    expect(fragment.ogImageWidth).toBeUndefined();
    expect(fragment.ogImageHeight).toBeUndefined();
  });

  it("dimensions mesurées : largeur 1200 et hauteur au même rapport", () => {
    const fragment = resoudreImagePartageArticle(
      {
        featuredImage: "https://images.unsplash.com/photo-123",
        featuredImageWidth: 4000,
        featuredImageHeight: 3000,
        photographerName: "Ada Martin",
        photographerUrl: "https://unsplash.com/@ada",
      },
      ORIGINE,
    );

    expect(fragment.ogImageWidth).toBe(1200);
    expect(fragment.ogImageHeight).toBe(900);
  });

  it("sans mesure, une URL Unsplash qui fixe w et h donne 1200 × hauteur au même rapport", () => {
    const fragment = resoudreImagePartageArticle(
      {
        featuredImage: "https://images.unsplash.com/photo-123?w=1080&h=720&fit=crop&auto=format",
        photographerName: "Ada Martin",
        photographerUrl: "https://unsplash.com/@ada",
      },
      ORIGINE,
    );
    expect(fragment.ogImageWidth).toBe(1200);
    expect(fragment.ogImageHeight).toBe(800);
    expect(fragment.ogImage).toContain("w=1200");
    expect(fragment.ogImage).toContain("h=800");
    expect(fragment.ogImage).toContain("fit=crop");
  });

  it("photo Unsplash sans crédit complet ou image tierce : illustration de rubrique", () => {
    const sansCredit = resoudreImagePartageArticle(
      {
        featuredImage: "https://images.unsplash.com/photo-123?w=1080",
        photographerName: "Ada Martin",
        categorySlug: "blog-formations-ia",
      },
      ORIGINE,
    );
    expect(sansCredit.ogImage).toBe("https://axion-ia.com/api/og/article/formation");
    expect(sansCredit.ogImageWidth).toBe(1200);
    expect(sansCredit.ogImageHeight).toBe(675);

    const locale = resoudreImagePartageArticle(
      { featuredImage: "/images/vieille-photo.jpg" },
      ORIGINE,
    );
    expect(locale.ogImage).toBe("https://axion-ia.com/api/og/article/generale");
  });

  it("sans rien, l'illustration de la rubrique générale est posée", () => {
    expect(
      resoudreImagePartageArticle({ ogImage: null, featuredImage: null }, ORIGINE).ogImage,
    ).toBe("https://axion-ia.com/api/og/article/generale");
  });

  it("un chemin relatif devient absolu — aucun robot social ne résout un chemin", () => {
    // Le précédent : la garde du feuilletoir (catalogue, PR #699) vérifie
    // exactement cette propriété, pour la même raison.
    const fragment = resoudreImagePartageArticle({ ogImage: "/og/local.png" }, ORIGINE);

    expect(fragment.ogImage).toBe("https://axion-ia.com/og/local.png");
  });

  it("une surcharge vide ou blanche ne compte pas comme un choix", () => {
    const fragment = resoudreImagePartageArticle(
      { ogImage: "   ", featuredImage: "/hero.png" },
      ORIGINE,
    );

    expect(fragment.ogImage).toBe("https://axion-ia.com/api/og/article/generale");
  });

  it("dimensions déclarées seulement si la surcharge a été MESURÉE", () => {
    const mesuree = resoudreImagePartageArticle(
      { ogImage: "/og/a.png", ogImageWidth: 1200, ogImageHeight: 675 },
      ORIGINE,
    );
    expect(mesuree.ogImageWidth).toBe(1200);
    expect(mesuree.ogImageHeight).toBe(675);

    const nonMesuree = resoudreImagePartageArticle({ ogImage: "/og/b.png" }, ORIGINE);
    expect(nonMesuree.ogImageWidth).toBeUndefined();
    expect(nonMesuree.ogImageHeight).toBeUndefined();

    // Une hauteur nulle n'est pas une mesure : c'est une colonne jamais remplie.
    const zero = resoudreImagePartageArticle(
      { ogImage: "/og/c.png", ogImageWidth: 1200, ogImageHeight: 0 },
      ORIGINE,
    );
    expect(zero.ogImageWidth).toBeUndefined();
  });
});
