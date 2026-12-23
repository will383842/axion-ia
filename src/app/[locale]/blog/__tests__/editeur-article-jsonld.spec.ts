// @vitest-environment node
/** GEO-F (audit du ticket 4477, C58) : `publisher` explicite et `author` Person sur les articles du blog. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { avecEditeurEtAuteur, editeurArticleJsonLd } from "../editeur-article";
import { BRAND, FOUNDER_PERSON_ID } from "@/lib/brand";
import { auteurArticleJsonLd } from "@/lib/blog/auteur-article";
import { buildArticleJsonLd, buildOrganizationJsonLd } from "@/lib/seo";
import { buildBlogPostingEquipeJsonLd } from "@/lib/seo-content-gen-factories";

const enBase = buildBlogPostingEquipeJsonLd({
  title: "Un article",
  description: "Un résumé",
  slug: "un-article",
  locale: "fr",
  publishedAt: "2026-11-01",
  updatedAt: "2026-11-02",
  urlSegment: "blog",
  auteur: auteurArticleJsonLd("fr"),
});

const historique = (signature: string) =>
  buildArticleJsonLd({
    locale: "fr",
    path: "/blog/ancien",
    headline: "Ancien article",
    description: "Un résumé",
    datePublished: "2026-05-01",
    authorName: signature,
    authorSlug: signature.toLowerCase(),
  });

describe("éditeur des articles du blog", () => {
  it("est une Organization nommée, avec adresse et logo", () => {
    expect(editeurArticleJsonLd()).toMatchObject({
      "@type": "Organization",
      name: "Axion-IA.com",
      url: BRAND.url,
      logo: { "@type": "ImageObject", url: expect.stringMatching(/^https?:\/\/.+\.png$/) },
    });
  });

  it("ne contredit pas l'Organization du site : mêmes valeurs, même @id", () => {
    const site = buildOrganizationJsonLd({ locale: "fr" }) as Record<string, unknown>;
    for (const [cle, valeur] of Object.entries(editeurArticleJsonLd())) {
      expect(site[cle], cle).toEqual(valeur);
    }
  });

  it("article en base : seul publisher change, l'auteur reste Williams Jullin", () => {
    const ld = avecEditeurEtAuteur(enBase, "Williams Jullin", "fr");
    expect(ld).toEqual({ ...enBase, publisher: editeurArticleJsonLd() });
    expect(ld["author"]).toMatchObject({
      "@type": "Person",
      "@id": FOUNDER_PERSON_ID,
      name: "Williams Jullin",
    });
  });

  it.each(["Will", "Williams Jullin"])("article historique signé « %s » : même Person", (nom) => {
    const ld = avecEditeurEtAuteur(historique(nom), nom, "fr");
    expect(ld["author"]).toEqual(auteurArticleJsonLd("fr"));
    expect(ld["publisher"]).toEqual(editeurArticleJsonLd());
  });

  it("une autre signature n'est jamais attribuée à Williams Jullin", () => {
    const ld = avecEditeurEtAuteur(historique("Autre Auteur"), "Autre Auteur", "fr");
    expect(ld["author"]).toMatchObject({ "@type": "Person", name: "Autre Auteur" });
    expect(ld["author"]).not.toHaveProperty("@id");
    expect(ld["publisher"]).toEqual(editeurArticleJsonLd());
  });

  it("la page émet le nœud complété, dans tous ses rendus", () => {
    const page = readFileSync("src/app/[locale]/blog/[slug]/page.tsx", "utf8");
    expect(page).toContain(
      "const articleJsonLd = avecEditeurEtAuteur(noeudArticle, view.author, loc);",
    );
    // Déclaration, puis unique lecture : le nœud brut n'est jamais rendu tel quel.
    expect(page.match(/\bnoeudArticle\b/g)).toHaveLength(2);
  });
});
