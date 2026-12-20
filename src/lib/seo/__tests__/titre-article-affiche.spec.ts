/**
 * Titre affiché des articles (F148, D8) : toujours rendu seul, jamais suffixé par la marque,
 * quelle que soit sa longueur (avant : suffixe seulement sous 45 caractères).
 */

import { describe, it, expect } from "vitest";

import { buildProductMetadata } from "@/lib/seo";

const titreDe = (n: number) => "Audit IA " + "x".repeat(n - 9);

async function titrePage(n: number, ogType: "article" | "website" = "article") {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: "/blog/exemple",
    title: titreDe(n),
    description: "Description d'exemple pour le titre affiché d'un article.",
    ogType,
  });
  return meta.title;
}

describe("titre affiché d'un article", () => {
  it.each([30, 44, 45, 46, 54, 60])(
    "%i caractères : rendu seul, sans la marque (une seule règle)",
    async (n) => {
      expect(await titrePage(n)).toEqual({ absolute: titreDe(n) });
    },
  );

  it("page hors article : inchangée", async () => {
    expect(await titrePage(54, "website")).toBe(titreDe(54));
  });
});
