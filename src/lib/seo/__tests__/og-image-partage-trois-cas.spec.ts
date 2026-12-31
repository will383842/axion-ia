/**
 * Image de partage d'un article : photo Unsplash, photo maison, sans photo, interrupteur
 * `OG_ARTICLE_CARTE_ENABLED` éteint puis allumé.
 *
 * Éteint, la photo Unsplash au crédit complet est l'image de partage, servie par Unsplash : choix
 * voulu (F148, D1 ; règle du hotlink de `photo-unsplash.ts`). Allumé, chaque article partage sa
 * carte, rendue par notre domaine, avec un texte alternatif.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/seo/og-overrides", () => ({ surchargeOgPour: async () => null }));

import { buildProductMetadata, SITE_URL } from "@/lib/seo";
import { resoudreImagePartageArticle } from "@/lib/seo/og-image-article";

const CAS = {
  unsplash: {
    featuredImage: "https://images.unsplash.com/photo-123?w=1080&h=720",
    photographerName: "Ada Martin",
    photographerUrl: "https://unsplash.com/@ada",
  },
  maison: { featuredImage: "/images/blog/atelier.jpg" },
  sansPhoto: { featuredImage: null },
};

async function image(chemin: string, photo: (typeof CAS)[keyof typeof CAS]) {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: chemin,
    title: "Trier les demandes entrantes avec l'IA",
    description: "Ce qu'une entreprise peut confier à un tri automatique.",
    ogType: "article",
    ...resoudreImagePartageArticle(photo, SITE_URL),
  });
  const og = meta.openGraph?.images as Array<{
    url: string;
    width?: number;
    height?: number;
    alt?: string;
  }>;
  return { og: og[0]!, twitter: JSON.stringify(meta.twitter?.images) };
}

afterEach(() => vi.unstubAllEnvs());

describe.each(["/blog/un-article", "/actualites/une-actualite"])("%s", (chemin) => {
  it("éteint : photo Unsplash chez Unsplash, les deux autres chez nous", async () => {
    const unsplash = await image(chemin, CAS.unsplash);
    expect(unsplash.og.url).toContain("https://images.unsplash.com/");
    for (const photo of [CAS.maison, CAS.sansPhoto]) {
      const { og } = await image(chemin, photo);
      expect(og.url.startsWith(`${SITE_URL}/api/og/`)).toBe(true);
      expect([og.width, og.height]).toEqual([1200, 675]);
      expect(og.alt).toBeTruthy();
    }
  });

  it.each(Object.keys(CAS) as Array<keyof typeof CAS>)(
    "allumé, %s : la carte de l'article, sur notre domaine",
    async (cas) => {
      vi.stubEnv("OG_ARTICLE_CARTE_ENABLED", "true");
      const { og, twitter } = await image(chemin, CAS[cas]);
      expect(og.url.startsWith(`${SITE_URL}/api/og/carte/page${chemin}`)).toBe(true);
      expect([og.width, og.height]).toEqual([1200, 675]);
      expect(og.alt).toBeTruthy();
      expect(twitter).toContain(`/api/og/carte/page${chemin}`);
      expect(twitter).not.toContain("unsplash");
    },
  );
});
