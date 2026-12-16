/**
 * Titre affiché des articles : la marque ajoutée par le gabarit
 * (« %s · Axion-IA.com ») ne doit pas faire dépasser 60 caractères.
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
  it("54 caractères : rendu seul, sans la marque", async () => {
    expect(await titrePage(54)).toEqual({ absolute: titreDe(54) });
  });

  it("44 caractères : la marque est ajoutée", async () => {
    expect(await titrePage(44)).toEqual({ absolute: `${titreDe(44)} · Axion-IA.com` });
  });

  it("45 caractères : laissé au gabarit (60 au total) ; 46 : rendu seul", async () => {
    expect(await titrePage(45)).toBe(titreDe(45));
    expect(await titrePage(46)).toEqual({ absolute: titreDe(46) });
  });

  it("page hors article : inchangée", async () => {
    expect(await titrePage(54, "website")).toBe(titreDe(54));
  });
});
