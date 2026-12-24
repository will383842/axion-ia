// Le manifeste des images de page alimente le plan du site d'images : il ne doit citer
// aucune image cachée de Google (IMAGES_MASQUEES), ni ses copies hors galerie.

import { basename, extname } from "node:path";

import { describe, expect, it } from "vitest";

import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";

const sansPrefixe = (slug: string) => slug.replace(/^axion-ia-/, "");
const MASQUEES = new Set(IMAGES_MASQUEES.map((i) => sansPrefixe(i.slug)));

/** Copies hors galerie portant des pourcentages sans source (sous un autre nom que la fiche). */
const COPIES = new Set([
  "bilan-formation-ia-equipe-autonome",
  "equipe-pme-formation-ia-atelier-pratique",
]);

const slugDe = (src: string) => sansPrefixe(basename(src, extname(src)).replace(/-thumb$/, ""));
const interdite = (src: string) =>
  MASQUEES.has(slugDe(src)) || (src.startsWith("/illustrations/") && COPIES.has(slugDe(src)));

describe("manifeste des images de page", () => {
  it("ne cite aucune image cachée", () => {
    const fautes = PAGE_IMAGES_MANIFEST.flatMap((page) =>
      page.images.filter((i) => interdite(i.src)).map((i) => `${page.path} → ${i.src}`),
    );
    expect(fautes).toEqual([]);
  });

  it("reconnaît une image cachée quelle que soit sa forme", () => {
    const slug = IMAGES_MASQUEES[0]!.slug;
    for (const src of [
      `/images/${slug}.webp`,
      `/images/${slug}-thumb.avif`,
      `/illustrations/x/${sansPrefixe(slug)}.png`,
      "/illustrations/formations/bilan-formation-ia-equipe-autonome.avif",
    ]) {
      expect(interdite(src), src).toBe(true);
    }
  });
});
