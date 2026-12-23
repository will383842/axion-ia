/** Brève : l'image cachée ne sort ni en image de partage, ni dans les métadonnées. */
import { describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ image: "" }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    articleTranslation: {
      findFirst: vi.fn(async () => ({
        slug: "breve",
        title: "Brève",
        body: "<p>Texte</p>",
        bodyText: "Texte",
        excerpt: "Résumé",
        metaTitle: null,
        metaDescription: null,
        updatedAt: new Date("2026-11-01"),
        ogImage: bd.image,
        article: { featuredImage: bd.image, category: null, author: null },
      })),
    },
  },
}));

vi.mock("@/i18n/navigation", () => ({ Link: () => null, redirect: () => null }));

import { generateMetadata } from "@/app/[locale]/actualites/[slug]/page";

const CACHEE = "images/axion-ia-audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre.webp";
const VISIBLE = "images/axion-ia-audit-ia-entreprise-prete-intelligence-artificielle-banniere.webp";

async function metadonnees(image: string): Promise<string> {
  bd.image = image;
  return JSON.stringify(
    await generateMetadata({ params: Promise.resolve({ locale: "fr", slug: "breve" }) }),
  );
}

describe("métadonnées d'une brève", () => {
  it("ne reprennent pas une image cachée", async () => {
    expect(await metadonnees(CACHEE)).not.toContain(CACHEE);
  });

  it("gardent une image non cachée choisie pour le partage", async () => {
    expect(await metadonnees(VISIBLE)).toContain(VISIBLE);
  });
});
