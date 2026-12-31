/**
 * Signature des articles : une seule personne, Williams Jullin, partout où un article est rendu.
 * Le test échoue si le nom de l'ancienne signature réapparaît dans le code de rendu d'un article.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { auteurArticleJsonLd, AUTEUR_ARTICLE } from "../auteur-article";
import { bylineAuteurArticle } from "../auteur-article-byline";
import { FOUNDER, FOUNDER_PERSON_ID, founderUrl } from "@/lib/brand";

const RACINE = join(__dirname, "..", "..", "..", "..");

/** Code sans commentaires : on contrôle ce qui est rendu ou émis, pas l'historique expliqué. */
function codeSansCommentaires(chemin: string): string {
  return readFileSync(chemin, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

const FICHIERS_RENDU_ARTICLE = [
  "src/app/[locale]/blog/[slug]/page.tsx",
  "src/app/[locale]/blog/apercu-gabarit/[gabarit]/exemple-article.ts",
  "src/app/[locale]/blog/_v2027/CorpsArticle.tsx",
  "src/app/[locale]/actualites/[slug]/page.tsx",
  "src/app/[locale]/actualites/[slug]/_v2027/Corps.tsx",
  "src/app/[locale]/guides/[slug]/page.tsx",
  "src/app/[locale]/blog/feed.xml/route.ts",
  "src/lib/blog/auteur-article.ts",
  "src/lib/blog/auteur-article-byline.ts",
  ...readdirSync(join(RACINE, "src/components/article-v2/gabarits"))
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => `src/components/article-v2/gabarits/${f}`),
  "src/components/article-v2/types.ts",
];

describe("signature des articles", () => {
  it.each(FICHIERS_RENDU_ARTICLE)("%s ne nomme ni « Manon » ni « plume IA »", (fichier) => {
    const code = codeSansCommentaires(join(RACINE, fichier));
    expect(code).not.toMatch(/manon/i);
    expect(code).not.toMatch(/plume\s+ia/i);
  });

  it("la signature visible est celle de Williams Jullin, avec sa fiche et son portrait", () => {
    for (const locale of ["fr", "en"] as const) {
      const b = bylineAuteurArticle(locale);
      expect(b.nom).toBe("Williams Jullin");
      expect(b.href).toBe("/equipe/williams");
      expect(b.avatarUrl).toMatch(/^\/illustrations\//);
      expect(b.linkedinUrl).toBe(FOUNDER.linkedin);
    }
    expect(AUTEUR_ARTICLE.nom).toBe("Williams Jullin");
  });
});

describe("JSON-LD de l'auteur d'un article", () => {
  const auteur = auteurArticleJsonLd("fr");

  it("est le Person de la fiche (même @id), complet", () => {
    expect(auteur).toMatchObject({
      "@type": "Person",
      "@id": FOUNDER_PERSON_ID,
      name: "Williams Jullin",
      url: founderUrl(),
      jobTitle: FOUNDER.jobTitleFr,
      sameAs: [...FOUNDER.profilsSociaux],
    });
    expect((auteur.worksFor as { "@id": string })["@id"]).toMatch(/\/#organization$/);
    expect(String(auteur.image)).toMatch(/^https?:\/\/.+\/illustrations\//);
  });

  it("suit la langue pour la fonction, sans changer l'identité", () => {
    const en = auteurArticleJsonLd("en");
    expect(en.jobTitle).toBe(FOUNDER.jobTitleEn);
    expect(en["@id"]).toBe(auteur["@id"]);
  });

  it("ne contient aucune trace de l'ancienne signature", () => {
    expect(JSON.stringify(auteur)).not.toMatch(/manon|plume/i);
  });
});
