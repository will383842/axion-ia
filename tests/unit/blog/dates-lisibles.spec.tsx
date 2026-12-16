/** Les dates montrées au lecteur sont en toutes lettres ; `dateTime` reste ISO. */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { dateLisible } from "@/lib/date-lisible";

vi.mock("next-intl", () => ({
  useTranslations: () => (k: string) =>
    k === "publieLe" ? "Publié le" : k === "misAJourLe" ? "Mis à jour le" : k,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (p: { href: string; children: React.ReactNode }) => <a href={p.href}>{p.children}</a>,
}));

const { HerosArticle } = await import("@/components/article-v2/HerosArticle");
const { AuthorByline } = await import("@/components/knowledge/public/AuthorByline");
const { ArticleSources } = await import("@/components/content-gen/ArticleSources");
const { ArticleCard } = await import("@/components/marketing/ArticleCard");

/** Texte visible, sans les balises ni les commentaires que React glisse entre deux textes. */
const texte = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ");

describe("dateLisible", () => {
  it("met en toutes lettres un jour ISO ou un horodatage, sans décaler le jour", () => {
    expect(dateLisible("2026-08-16", "fr")).toBe("16 août 2026");
    expect(dateLisible("2026-08-16T00:00:00.000Z", "fr")).toBe("16 août 2026");
    expect(dateLisible("2026-12-31T23:30:00.000Z", "fr")).toBe("31 décembre 2026");
    expect(dateLisible("2026-08-16", "en")).toBe("16 August 2026");
  });

  it("rend telle quelle une valeur déjà formatée ou illisible", () => {
    expect(dateLisible("16 août 2026", "fr")).toBe("16 août 2026");
    expect(dateLisible("2026-13-45", "fr")).toBe("2026-13-45");
    expect(dateLisible("", "fr")).toBe("");
  });
});

describe("rendu des dates d'un article", () => {
  it("en-tête des gabarits : texte en toutes lettres, attribut dateTime ISO", () => {
    const html = renderToStaticMarkup(
      <HerosArticle
        gabarit="analyse"
        categorie="Catégorie"
        titre={{ lead: "Titre" }}
        chapo={null}
        auteur="Auteur"
        auteurHref="/equipe/auteur"
        publieLe="2026-08-16"
        misAJourLe="2026-12-02"
        tempsLecture={null}
        pageUrl="https://x.test/fr/blog/a"
        titreArticle="Titre"
      />,
    );
    expect(html).toContain('<time dateTime="2026-08-16">');
    expect(html).toContain('<time dateTime="2026-12-02">');
    expect(texte(html)).toContain("Publié le 16 août 2026");
    expect(texte(html)).toContain("Mis à jour le 2 décembre 2026");
  });

  it("carte auteur (blog, guides, actualités)", () => {
    const html = renderToStaticMarkup(
      <AuthorByline
        authorName="Auteur"
        publishedAt={new Date("2026-08-16T00:00:00.000Z")}
        lastReviewedAt={new Date("2026-12-02T23:30:00.000Z")}
        locale="fr"
        emitJsonLd={false}
      />,
    );
    expect(html).toContain('dateTime="2026-08-16T00:00:00.000Z"');
    expect(texte(html)).toContain("16 août 2026");
    expect(texte(html)).toContain("2 décembre 2026");
    expect(texte(html)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it("sources : dernière vérification", () => {
    const html = renderToStaticMarkup(
      <ArticleSources
        items={[{ name: "Source", url: "https://example.org/a" }]}
        locale="fr"
        lastVerified="2026-08-16"
      />,
    );
    expect(html).toContain('dateTime="2026-08-16"');
    expect(texte(html)).toContain("16 août 2026");
  });

  it("cartes « À lire aussi »", () => {
    const html = renderToStaticMarkup(
      <ArticleCard href="/blog/a" title="Titre" excerpt="Extrait" publishedAt="2026-09-13" />,
    );
    expect(html).toContain('<time dateTime="2026-09-13">13 septembre 2026</time>');
  });

  it("page d'article hors gabarits : les deux dates passent par dateLisible", () => {
    const src = readFileSync("src/app/[locale]/blog/[slug]/page.tsx", "utf8");
    expect(src).toContain("{dateLisible(view.publishedAt, loc)}");
    expect(src).toContain("{dateLisible(view.updatedAt ?? view.publishedAt, loc)}");
  });
});
