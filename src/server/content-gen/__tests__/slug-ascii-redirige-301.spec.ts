/**
 * #3240 : les slugs d'actualités passent en ASCII au prochain rafraîchissement.
 * Preuve que l'ancien slug accentué, une fois renommé, redirige en 301 vers le
 * nouveau (recordSlugChange → findArticleSlugRedirect), et qu'un slug déjà ASCII,
 * même long, n'est jamais renommé.
 */
import { describe, expect, it, vi } from "vitest";

interface LigneHistorique {
  articleId: string;
  oldLocale: "fr" | "en";
  oldSlug: string;
}
const historique: LigneHistorique[] = [];
const articles = new Map<
  string,
  { status: string; isNews: boolean; templateVariant: string | null; slug: string }
>();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    articleSlugHistory: {
      findFirst: async (args: { where: { oldSlug: string; oldLocale: "fr" | "en" } }) => {
        const h = historique.find(
          (l) => l.oldSlug === args.where.oldSlug && l.oldLocale === args.where.oldLocale,
        );
        if (!h) return null;
        const a = articles.get(h.articleId)!;
        return {
          article: {
            status: a.status,
            isNews: a.isNews,
            templateVariant: a.templateVariant,
            translations: [{ slug: a.slug }],
          },
        };
      },
    },
  },
}));

import { findArticleSlugRedirect, recordSlugChange } from "../slug-history";
import { decoderSlugUrl } from "@/lib/slug";
import { refreshRenommeLeSlug, SLUG_COLONNE_MAX, slugAsciiArticle } from "../lib/new-article-slug";

const clientEnMemoire = {
  articleSlugHistory: {
    upsert: async (args: { create: LigneHistorique }) => {
      if (!historique.some((l) => l.oldSlug === args.create.oldSlug)) {
        historique.push({
          articleId: args.create.articleId,
          oldLocale: args.create.oldLocale,
          oldSlug: args.create.oldSlug,
        });
      }
      return {};
    },
  },
};

describe("slug d'actualité accentué → ASCII : 301 de l'ancien vers le nouveau", () => {
  it("l'ancien slug accentué redirige vers le slug ASCII", async () => {
    const ancien = "plan-trump-autorégulation-tech-risques-ia";
    const nouveau = slugAsciiArticle(ancien, "Plan Trump", "article-x");
    expect(nouveau).toBe("plan-trump-autoregulation-tech-risques-ia");

    articles.set("a1", { status: "published", isNews: true, templateVariant: null, slug: nouveau });
    await recordSlugChange(
      { articleId: "a1", oldSlug: ancien, newSlug: nouveau, locale: "fr" },
      clientEnMemoire as never,
    );

    const redirection = await findArticleSlugRedirect(ancien, "fr");
    expect(redirection?.newSlug).toBe(nouveau);
    expect(redirection?.isNews).toBe(true);
  });

  it("l'URL réellement demandée par Google (%-encodée) retrouve la redirection", async () => {
    const ancien = "plan-trump-autorégulation-tech-risques-ia";
    const nouveau = "plan-trump-autoregulation-tech-risques-ia";
    articles.set("a2", { status: "published", isNews: true, templateVariant: null, slug: nouveau });
    await recordSlugChange(
      { articleId: "a2", oldSlug: ancien.normalize("NFC"), newSlug: nouveau, locale: "fr" },
      clientEnMemoire as never,
    );
    for (const brut of [
      "plan-trump-autor%C3%A9gulation-tech-risques-ia",
      "plan-trump-autore%CC%81gulation-tech-risques-ia",
    ]) {
      const r = await findArticleSlugRedirect(decoderSlugUrl(brut), "fr");
      expect(r?.newSlug).toBe(nouveau);
    }
  });

  it("aucune historisation quand le slug ASCII ne change pas", async () => {
    const avant = historique.length;
    const slug = slugAsciiArticle("deja-ascii", "Titre", "r");
    await recordSlugChange(
      { articleId: "a1", oldSlug: "deja-ascii", newSlug: slug, locale: "fr" },
      clientEnMemoire as never,
    );
    expect(historique).toHaveLength(avant);
  });
});

describe("slugAsciiArticle — ne renomme jamais un slug déjà ASCII", () => {
  it("garde un slug ASCII de 81 à 255 caractères tel quel (colonne VarChar(255))", () => {
    const long = "mot-".repeat(49) + "fin"; // 199 caractères
    expect(long.length).toBeGreaterThan(80);
    expect(long.length).toBeLessThanOrEqual(SLUG_COLONNE_MAX);
    expect(slugAsciiArticle(long, "Titre", "r")).toBe(long);
  });

  it("un slug accentué est coupé à 80 par slugify, sans tiret final", () => {
    const accentue = "é".repeat(5) + "-" + "a".repeat(100);
    const r = slugAsciiArticle(accentue, "Titre", "r");
    expect(r.length).toBeLessThanOrEqual(80);
    expect(r).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it("un slug ASCII au-delà de 255 passe par slugify (borne de la colonne)", () => {
    const trop = "a".repeat(300);
    expect(slugAsciiArticle(trop, "Titre", "r").length).toBeLessThanOrEqual(80);
  });

  it("refresh : un slug ASCII conservé n'est jamais renommé, même si le générateur en propose un autre", () => {
    expect(refreshRenommeLeSlug("mon-slug-propre", "autre-slug")).toBe(false);
    expect(refreshRenommeLeSlug("mon-slug-propre", "mon-slug-propre")).toBe(false);
    expect(refreshRenommeLeSlug(null, "nouveau")).toBe(false);
  });

  it("refresh : un slug accentué conservé est renommé vers le slug ASCII", () => {
    expect(
      refreshRenommeLeSlug("plan-trump-autorégulation-ia", "plan-trump-autoregulation-ia"),
    ).toBe(true);
  });
});
