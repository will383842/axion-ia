/** Un article déjà publié ne montre plus une image de la banque cachée depuis. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { IMAGES_MASQUEES, imageEstMasquee } from "@/content/galerie/images-masquees";

import { photoEstCachee, photoMontrable, sansPhotoCachee } from "../photo-article-cachee";
import { SLUG_HISTORIQUE } from "../redirections-g9-3";

const CACHEE = "axion-ia-audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre";
const VISIBLE = "axion-ia-audit-ia-entreprise-prete-intelligence-artificielle-banniere";

describe("photo d'article cachée", () => {
  it("le cas de test reste juste", () => {
    expect(imageEstMasquee(CACHEE)).toBe(true);
    expect(imageEstMasquee(VISIBLE)).toBe(false);
  });

  it.each([
    `images/${CACHEE}.webp`,
    `/images/${CACHEE}.avif`,
    `/images/${CACHEE}-thumb.webp?v=abc`,
    `https://axion-ia.com/images/${CACHEE}.webp`,
  ])("reconnaît %s", (src) => {
    expect(photoEstCachee(src)).toBe(true);
    expect(photoMontrable(src)).toBeNull();
  });

  it.each([
    `images/${VISIBLE}.webp`,
    `https://exemple.test/images/${CACHEE}.webp`,
    "https://images.unsplash.com/photo-1?w=1080",
    "/image-bank/asset-1/image-lg.webp",
    "",
    null,
  ])("laisse %s inchangée", (src) => {
    expect(photoMontrable(src)).toBe(src);
  });

  it("chaque image cachée est reconnue par son fichier, ancien nom compris", () => {
    for (const { slug } of IMAGES_MASQUEES) {
      const fichier = `images/${SLUG_HISTORIQUE[slug] ?? slug}.webp`;
      const present = existsSync(join(process.cwd(), "public", fichier));
      expect(present, fichier).toBe(true);
      expect(photoEstCachee(fichier), fichier).toBe(true);
    }
  });

  it("retire photo, texte alternatif et crédit ensemble, sans toucher au reste", () => {
    const article = {
      id: "a",
      featuredImage: `images/${CACHEE}.webp`,
      featuredImageAltFr: "alt",
      featuredImagePhotographerName: "nom",
    };
    expect(sansPhotoCachee(article)).toEqual({
      id: "a",
      featuredImage: null,
      featuredImageAltFr: null,
      featuredImagePhotographerName: null,
    });
    expect(article.featuredImage).not.toBeNull();
    const visible = { ...article, featuredImage: `images/${VISIBLE}.webp` };
    expect(sansPhotoCachee(visible)).toBe(visible);
  });
});
