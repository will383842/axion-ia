/**
 * Sprint v7 Phase 11 — Tests Speakable universel.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import {
  buildSpeakableSpecification,
  injectSpeakableInto,
  withUniversalSpeakable,
  DEFAULT_SPEAKABLE_SELECTORS,
  SELECTEURS_SPEAKABLE_ANCIENNES_PAGES,
} from "../speakable-universal";

describe("Phase 11 Speakable universel", () => {
  it("S1: buildSpeakableSpecification retourne SpeakableSpecification avec defaults", () => {
    const spec = buildSpeakableSpecification();
    expect(spec["@type"]).toBe("SpeakableSpecification");
    expect(spec.cssSelector).toEqual(DEFAULT_SPEAKABLE_SELECTORS);
    expect(spec.xpath).toBeUndefined();
  });

  it("S2: buildSpeakableSpecification accepte selectors custom", () => {
    const spec = buildSpeakableSpecification({ selectors: [".my-section"] });
    expect(spec.cssSelector).toEqual([".my-section"]);
  });

  it("S3: buildSpeakableSpecification accepte xpath", () => {
    const spec = buildSpeakableSpecification({
      selectors: ["h1"],
      xpath: ["//article/p[1]"],
    });
    expect(spec.xpath).toEqual(["//article/p[1]"]);
  });

  it("S4: injectSpeakableInto ajoute speakable au schema", () => {
    const schema = { "@type": "WebPage", name: "Test" };
    const enriched = injectSpeakableInto(schema);
    expect(enriched.speakable).toBeDefined();
    expect(enriched.speakable["@type"]).toBe("SpeakableSpecification");
    // Préserve les autres props
    expect(enriched["@type"]).toBe("WebPage");
    expect(enriched.name).toBe("Test");
  });

  it("S5: injectSpeakableInto idempotent (n'écrase pas si déjà présent)", () => {
    const existing = buildSpeakableSpecification({ selectors: [".existing"] });
    const schema = { "@type": "WebPage", speakable: existing };
    const enriched = injectSpeakableInto(schema);
    expect(enriched.speakable).toBe(existing); // identité d'objet
    expect(enriched.speakable.cssSelector).toEqual([".existing"]);
  });

  it("S6: withUniversalSpeakable retourne schema tel-quel si selectors vide (no-op)", () => {
    const schema = { "@type": "WebPage", name: "X" };
    const result = withUniversalSpeakable(schema, []);
    expect(result).toBe(schema); // identité d'objet, pas de wrap
  });

  it("S7: withUniversalSpeakable applique injectSpeakable si selectors non-vide", () => {
    const schema = { "@type": "Article", headline: "Y" };
    const result = withUniversalSpeakable(schema);
    expect("speakable" in result).toBe(true);
  });

  it("S8: le défaut ne porte que les deux sélecteurs que les pages 2027 rendent (audit S9)", () => {
    expect([...DEFAULT_SPEAKABLE_SELECTORS]).toEqual(["#hero-heading", "[data-en-bref]"]);
  });

  it("S9: les anciennes pages gardent leurs sélecteurs, au caractère près", () => {
    expect([...SELECTEURS_SPEAKABLE_ANCIENNES_PAGES]).toEqual([
      "h1",
      '[itemprop="text"]',
      ".speakable",
      ".direct-answer",
      "#axion-direct-answer",
      "[data-answer]",
    ]);
  });
});

/** Fichiers `.ts`/`.tsx` sous un dossier, hors tests. */
function sources(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : sources(chemin);
    return /\.tsx?$/.test(e.name) && !/\.(spec|test)\.tsx?$/.test(e.name) ? [chemin] : [];
  });
}

describe("Speakable : aucun sélecteur mort au défaut, aucun défaut hérité dans une page 2027 (audit S9)", () => {
  const racine = join(process.cwd(), "src");
  const fichiers = sources(racine).map((f) => ({ f, src: readFileSync(f, "utf8") }));
  const v2027 = fichiers.filter(({ f }) => f.includes("_v2027"));

  it("un dossier _v2027 ne passe jamais les sélecteurs des anciennes pages", () => {
    expect(v2027.length).toBeGreaterThan(100);
    for (const { f, src } of v2027) {
      expect(src, f).not.toContain("SELECTEURS_SPEAKABLE_ANCIENNES_PAGES");
    }
  });

  it("une page 2027 qui prend le défaut rend bien #hero-heading et [data-en-bref] dans son dossier", () => {
    const auDefaut = v2027.filter(
      ({ src }) => /speakable:\s*true/.test(src) || /buildSpeakableSpecification\(\s*\)/.test(src),
    );
    // Garde anti-test-vide : au moins une page 2027 s'appuie sur le défaut.
    expect(auDefaut.length).toBeGreaterThan(0);
    for (const { f } of auDefaut) {
      const dossier = f.slice(0, f.indexOf("_v2027") + "_v2027".length);
      const rendu = sources(dossier)
        .map((x) => readFileSync(x, "utf8"))
        .join("\n");
      expect(rendu, `${f} : pas de id="hero-heading"`).toContain('id="hero-heading"');
      expect(rendu, `${f} : pas de data-en-bref`).toContain("data-en-bref");
    }
  });

  it("hors _v2027, plus aucun appel au défaut : chaque ancienne page nomme ses sélecteurs", () => {
    const hors = fichiers.filter(
      ({ f }) =>
        !f.includes("_v2027") &&
        !f.endsWith("speakable-universal.ts") &&
        // La fabrique elle-même : elle documente `speakable: true` dans ses commentaires.
        !f.endsWith(join("src", "lib", "seo.ts")),
    );
    for (const { f, src } of hors) {
      expect(/speakable:\s*true\b/.test(src), `${f} : speakable: true`).toBe(false);
      expect(/buildSpeakableSpecification\(\s*\)/.test(src), `${f} : défaut implicite`).toBe(false);
    }
  });
});
