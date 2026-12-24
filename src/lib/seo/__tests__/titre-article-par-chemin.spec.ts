// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { SCHEMAS } from "@/lib/images/regles";
import {
  accentDeCarteArticle,
  RUBRIQUES_ARTICLES,
  titreArticleDuChemin,
  titreDeCarteArticle,
} from "@/lib/seo/titre-article-par-chemin";

describe("titre de la carte d'un article", () => {
  it("borne à 8 mots et 80 signes, sans mot de liaison final", () => {
    const t = titreDeCarteArticle("Un deux trois quatre cinq six sept de la huit neuf dix");
    expect(t.split(" ").length).toBeLessThanOrEqual(8);
    expect(t).not.toMatch(/\b(de|la|des|et)$/);
    expect(titreDeCarteArticle("x ".repeat(100)).length).toBeLessThanOrEqual(80);
  });

  it("l'accent est un mot du titre, accepté par le schéma des cartes « article »", () => {
    const titre = titreDeCarteArticle("Comprendre les agents IA en entreprise");
    const accent = accentDeCarteArticle(titre);
    expect(accent).toBeDefined();
    expect(SCHEMAS.article.safeParse({ titre, accent }).success).toBe(true);
  });

  it("une page qui n'est pas un article n'est pas résolue", async () => {
    expect(await titreArticleDuChemin(["audit"])).toEqual({ article: false });
    expect(await titreArticleDuChemin(["audit", "cible"])).toEqual({ article: false });
    expect(await titreArticleDuChemin(["connaissances", "a", "b"])).toEqual({ article: false });
  });

  it("les sept rubriques d'articles sont déclarées", () => {
    expect([...RUBRIQUES_ARTICLES].sort()).toEqual(
      [
        "actualites",
        "blog",
        "cas-concrets",
        "centre-aide",
        "connaissances",
        "guides",
        "presse",
      ].sort(),
    );
  });

  it("un cas concret (source statique) rend son propre titre, sans base de données", async () => {
    const { CASE_STUDIES } = await import("@/content/case-studies");
    const cas = CASE_STUDIES[0]!;
    const r = await titreArticleDuChemin(["cas-concrets", cas.slug]);
    expect(r.article).toBe(true);
    expect(cas.fr.title).toContain((r.titre ?? "").split(" ")[0]);
  });
});

describe("carte des actualités : seulement avec OG_ARTICLE_CARTE_ENABLED", () => {
  it("éteint : aucune lecture, la carte de la rubrique reste servie telle quelle", async () => {
    vi.stubEnv("OG_ARTICLE_CARTE_ENABLED", "");
    expect(await titreArticleDuChemin(["actualites", "une-actualite"])).toEqual({ article: false });
    vi.unstubAllEnvs();
  });

  it("allumé : l'actualité est un article à carte propre", async () => {
    vi.stubEnv("OG_ARTICLE_CARTE_ENABLED", "true");
    expect(await titreArticleDuChemin(["actualites", "une-actualite"])).toMatchObject({
      article: true,
    });
    vi.unstubAllEnvs();
  });
});
