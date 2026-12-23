// `<meta name="author">` porte le nom de l'auteur, jamais une URL ; l'URL de la page
// d'auteur va dans `url` (lien d'auteur) et dans `article:author` (Open Graph).
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/seo/og-overrides", () => ({ surchargeOgPour: async () => null }));

import { buildProductMetadata } from "@/lib/seo";
import { FOUNDER, founderUrl } from "@/lib/brand";

describe("meta author d'un article", () => {
  it("affiche le nom, avec l'URL de la page d'auteur à part, et aucune « http » dans le nom", async () => {
    const meta = await buildProductMetadata({
      locale: "fr",
      path: "/actualites/exemple",
      title: "Un titre d'actualité assez long pour passer les filtres de longueur",
      description: "Une description d'actualité.",
      ogType: "article",
      article: { authors: [founderUrl()] },
    });
    const auteurs = (meta.authors ?? []) as Array<{ name?: string; url?: string | URL }>;
    expect(auteurs).toHaveLength(1);
    expect(auteurs[0]?.name).toBe(FOUNDER.fullName);
    expect(auteurs[0]?.name).not.toContain("http");
    expect(String(auteurs[0]?.url)).toBe(founderUrl());
    const og = meta.openGraph as { authors?: string[] } | undefined;
    expect(og?.authors).toEqual([founderUrl()]);
  });
});
