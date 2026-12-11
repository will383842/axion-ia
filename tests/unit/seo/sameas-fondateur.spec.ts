// Les profils sociaux du fondateur ont UNE source (`FOUNDER.profilsSociaux`) : tout nœud
// Person du fondateur porte le même `sameAs`, LinkedIn, Instagram et TikTok compris.
import { describe, expect, it } from "vitest";
import { FOUNDER } from "@/lib/brand";
import { buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";
import { auteurArticleJsonLd } from "@/lib/blog/auteur-article";

const ATTENDU = [
  "https://www.linkedin.com/in/williamsjullin/",
  "https://www.instagram.com/williamsjullin/",
  "https://www.tiktok.com/@williamsjullin",
];

describe("sameAs du fondateur", () => {
  it("la source unique porte les trois profils, dans cet ordre", () => {
    expect([...FOUNDER.profilsSociaux]).toEqual(ATTENDU);
    expect(FOUNDER.profilsSociaux[0]).toBe(FOUNDER.linkedin);
    expect(FOUNDER.profilsSociaux).toContain(FOUNDER.instagram);
    expect(FOUNDER.profilsSociaux).toContain(FOUNDER.tiktok);
  });

  it("le Person de la page d'autorité et l'auteur d'article reprennent la source", () => {
    expect(buildPersonWilliamsJsonLd("fr").sameAs).toEqual(ATTENDU);
    expect(auteurArticleJsonLd("fr").sameAs).toEqual(ATTENDU);
  });
});
