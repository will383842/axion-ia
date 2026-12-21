/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from "vitest";
import { FOUNDER, FOUNDER_PERSON_ID } from "@/lib/brand";
import { auteurArticleJsonLd, auteurBlogJsonLd } from "@/lib/blog/auteur-article";

describe("auteurBlogJsonLd", () => {
  const a = auteurBlogJsonLd() as Record<string, any>;
  it("Person Williams Jullin avec image, url de fiche et sameAs LinkedIn", () => {
    expect(a["@type"]).toBe("Person");
    expect(a["@id"]).toBe(FOUNDER_PERSON_ID);
    expect(a.name).toBe("Williams Jullin");
    expect(String(a.url)).toMatch(/\/fr\/equipe\/williams$/);
    expect(a.sameAs).toEqual([FOUNDER.linkedin]);
    expect(a.image["@type"]).toBe("ImageObject");
    expect(a.image.width).toBe(600);
    expect(a.image.height).toBe(600);
    expect(a.image.caption).toBe("Williams Jullin, fondateur d'Axion-IA.com");
  });
  it("auteurArticleJsonLd reste inchangé (image string, sameAs complet)", () => {
    const b = auteurArticleJsonLd() as Record<string, any>;
    expect(typeof b.image).toBe("string");
    expect(b.sameAs).toEqual([...FOUNDER.profilsSociaux]);
    expect(JSON.stringify(a)).not.toMatch(/manon/i);
  });
});
