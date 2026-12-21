import { describe, expect, it } from "vitest";
import { resolveNewArticleSlug, slugAsciiArticle, slugNouvelArticle } from "../new-article-slug";
import { slugSeo } from "../../chaine/branchement/slug-seo";

describe("resolveNewArticleSlug — refus des doublons", () => {
  it("garde le slug quand il est libre", async () => {
    const taken = new Set<string>();
    await expect(
      resolveNewArticleSlug("formation-ia-dirigeants-pme", async (s) => taken.has(s)),
    ).resolves.toBe("formation-ia-dirigeants-pme");
  });

  it("refuse (null) un slug déjà publié au lieu de suffixer -2", async () => {
    const taken = new Set(["meilleures-certifications-ia-france-2026-comparatif"]);
    const tested: string[] = [];
    const result = await resolveNewArticleSlug(
      "meilleures-certifications-ia-france-2026-comparatif",
      async (s) => {
        tested.push(s);
        return taken.has(s);
      },
    );
    expect(result).toBeNull();
    // Aucune variante suffixée n'est même envisagée.
    expect(tested).toEqual(["meilleures-certifications-ia-france-2026-comparatif"]);
  });
});

describe("slugAsciiArticle (V1-2)", () => {
  it("retire les accents d'un slug proposé", () => {
    expect(slugAsciiArticle("plan-trump-autorégulation-tech-risques-ia", "T", "r")).toBe(
      "plan-trump-autoregulation-tech-risques-ia",
    );
  });
  it("retombe sur le titre, puis sur le repli", () => {
    expect(slugAsciiArticle(undefined, "Été chaud", "r")).toBe("ete-chaud");
    expect(slugAsciiArticle("", "!!!", "article-ab12")).toBe("article-ab12");
  });
});

describe("slug vide : jamais accepté ni produit", () => {
  it("resolveNewArticleSlug refuse un slug vide ou blanc sans même interroger la base", async () => {
    let appels = 0;
    const pris = async () => {
      appels++;
      return false;
    };
    await expect(resolveNewArticleSlug("", pris)).resolves.toBeNull();
    await expect(resolveNewArticleSlug("  ", pris)).resolves.toBeNull();
    expect(appels).toBe(0);
  });

  it("slugAsciiArticle ne rend jamais de chaîne vide", () => {
    expect(slugAsciiArticle("", "???", "")).toBe("article");
    expect(slugAsciiArticle(undefined, "", "!!")).toBe("article");
    expect(slugAsciiArticle("", "???", "article-1a2b3c4d")).toBe("article-1a2b3c4d");
  });
});

describe("slugNouvelArticle (règle de titre unique, nouveaux articles)", () => {
  it("slugSeo(mot-clé) quand le mot-clé en donne un", () => {
    expect(
      slugNouvelArticle("budget IA comité de direction", "autre-slug", "Titre", "article-x"),
    ).toBe(slugSeo("budget IA comité de direction"));
  });
  it("mot-clé vide, blanc ou sans lettre : ancien comportement (slug proposé, titre, repli)", () => {
    expect(slugNouvelArticle("", "slug-propose", "Titre", "article-x")).toBe("slug-propose");
    expect(slugNouvelArticle("   ", "slug-propose", "Titre", "article-x")).toBe("slug-propose");
    expect(slugNouvelArticle(null, undefined, "Un titre clair", "article-x")).toBe(
      slugAsciiArticle(undefined, "Un titre clair", "article-x"),
    );
    expect(slugNouvelArticle("???", "slug-propose", "Titre", "article-x")).toBe("slug-propose");
  });
});
