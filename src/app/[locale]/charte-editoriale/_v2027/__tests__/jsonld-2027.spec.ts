/** JSON-LD de la charte v2027 : WebPage + Article (EEAT) repris de l'ancienne page, dateModified = DATE_MAJ_ISO. */
import { describe, expect, it } from "vitest";

import { DATE_MAJ_ISO } from "../contenu-2027";
import { jsonLdCharte2027 } from "../jsonld-2027";

describe("jsonLdCharte2027", () => {
  const graphe = jsonLdCharte2027() as ReadonlyArray<Record<string, unknown>>;
  const article = graphe.find((n) => n["@type"] === "Article");

  it("émet un WebPage et un Article", () => {
    expect(graphe.map((n) => n["@type"])).toEqual(expect.arrayContaining(["WebPage", "Article"]));
  });

  it("Article : mêmes champs que l'ancienne page, dateModified = DATE_MAJ_ISO", () => {
    expect(article).toBeDefined();
    expect(article).toMatchObject({
      headline: "Charte éditoriale Axion-IA.com",
      datePublished: "2026-05-18",
      dateModified: DATE_MAJ_ISO,
      articleSection: "Transparence éditoriale",
      keywords: "charte éditoriale, transparence IA, AI Act art. 50, EEAT, corrections",
    });
    expect(String(article?.description)).toContain("AI Act art. 50");
    expect(JSON.stringify(article)).toContain("/fr/charte-editoriale");
  });
});
