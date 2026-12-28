import { describe, expect, it } from "vitest";
import { memeTexte, texteFrInchange } from "@/features/admin-blog/texte-inchange";

const BASE = {
  title: "Titre FR",
  slug: "titre-fr",
  excerpt: "Chapeau\nsur deux lignes",
  body: "<p>Un</p>\n<p>Deux</p>",
  metaTitle: "Méta",
  metaDescription: "Description",
};

describe("memeTexte", () => {
  it("CRLF et CR valent LF, dans les deux sens", () => {
    expect(memeTexte("a\r\nb\rc", "a\nb\nc")).toBe(true);
    expect(memeTexte("a\nb", "a\r\nb")).toBe(true);
  });

  it("null, undefined et chaîne vide sont équivalents", () => {
    expect(memeTexte(null, undefined)).toBe(true);
    expect(memeTexte("", null)).toBe(true);
    expect(memeTexte(undefined, "")).toBe(true);
    expect(memeTexte(null, " ")).toBe(false);
  });

  it.each([
    ["espace final", "texte ", "texte"],
    ["casse", "Texte", "texte"],
    ["espaces doublés", "un  deux", "un deux"],
    ["saut de ligne ajouté", "un\n\ndeux", "un\ndeux"],
    ["espace insécable", "un\u00a0: deux", "un : deux"],
  ])("aucune autre tolérance : %s", (_nom, a, b) => {
    expect(memeTexte(a, b)).toBe(false);
  });
});

describe("texteFrInchange", () => {
  it("texte identique, fins de ligne du formulaire comprises", () => {
    const soumis = {
      ...BASE,
      excerpt: "Chapeau\r\nsur deux lignes",
      body: "<p>Un</p>\r\n<p>Deux</p>",
    };
    expect(texteFrInchange(soumis, BASE)).toBe(true);
  });

  it("traduction absente en base : jamais inchangé", () => {
    expect(texteFrInchange(BASE, null)).toBe(false);
    expect(texteFrInchange(BASE, undefined)).toBe(false);
  });

  it.each(["title", "slug", "excerpt", "body", "metaTitle", "metaDescription"] as const)(
    "un caractère de plus dans %s suffit",
    (champ) => {
      expect(texteFrInchange({ ...BASE, [champ]: `${BASE[champ]}x` }, BASE)).toBe(false);
    },
  );
});
