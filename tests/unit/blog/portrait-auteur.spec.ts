import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  PORTRAIT_AUTEUR_BLOG,
  PORTRAIT_REPLI,
  portraitAuteurBlog,
} from "@/lib/blog/portrait-auteur";

const dossier = join(process.cwd(), "public", "illustrations", "equipe-fondateur");

describe("portrait de l'auteur du blog", () => {
  it.each([
    ["williams-jullin-visage-104.webp", 104],
    ["williams-jullin-visage-156.webp", 156],
    ["williams-jullin-visage-240.webp", 240],
    ["williams-jullin-portrait-600.webp", 600],
  ])("%s existe, carré de %i px", async (f, n) => {
    const m = await sharp(join(dossier, f)).metadata();
    expect([m.width, m.height]).toEqual([n, n]);
  });

  it("alt exact et srcSet sur les trois tailles", () => {
    expect(PORTRAIT_AUTEUR_BLOG.alt).toBe("Williams Jullin, fondateur d'Axion-IA.com");
    expect(PORTRAIT_AUTEUR_BLOG.srcSet).toMatch(/104w.*156w.*240w/);
    expect(PORTRAIT_AUTEUR_BLOG.jsonLd.url).toMatch(/williams-jullin-portrait-600\.webp$/);
    expect(portraitAuteurBlog().src).toBe(PORTRAIT_AUTEUR_BLOG.src);
  });

  it("repli seulement si le fichier manque", () => {
    expect(portraitAuteurBlog(false).src).toBe(PORTRAIT_REPLI);
    expect(portraitAuteurBlog(true).src).toBe(PORTRAIT_AUTEUR_BLOG.src);
  });
});
