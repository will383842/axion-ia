/**
 * C28 — une actualité sans lien source n'est jamais publiée : le générateur la trace, la marque
 * (`sourceActualiteAbsente`) et la force en tier_3 ; le worker la compte « 0 source » pour la
 * porte de complétude.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { validateDataQuality } from "../../quality/data-quality-gate";

const lire = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("blog_from_rss sans rssItemLink", () => {
  it("le générateur trace l'absence et marque la sortie", () => {
    const code = lire("../blog-from-rss.ts");
    expect(code).toContain("const sourceActualiteAbsente = !input.rssItemLink?.trim()");
    expect(code).toMatch(/console\.warn\(\s*`\[blog-from-rss\][^`]*aucun lien source/);
    expect(code).toContain("source_actualite_absente: true");
    expect(code).toContain("soft404.isSoft404 || defautEditorial || sourceActualiteAbsente");
    expect(code).toContain("...(sourceActualiteAbsente ? { sourceActualiteAbsente: true } : {})");
  });

  it("le worker compte 0 source pour une telle actualité", () => {
    const code = lire("../../../queue/workers/content-publish-worker.ts");
    expect(code).toMatch(/output\.sourceActualiteAbsente === true\s*\?\s*0/);
  });

  it("la porte de complétude retient une actualité à 0 source", () => {
    const r = validateDataQuality({
      contentType: "blog_from_rss",
      keyTakeaway: null,
      expertQuote: null,
      faqJson: [],
      directAnswer: null,
      citationCount: 0,
    });
    expect(r.ok).toBe(false);
    expect(r.reasons.join(" ")).toContain("citations externes insuffisantes (0/2)");
  });
});
