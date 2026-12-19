import { describe, expect, it } from "vitest";
import { sansDocumentsInternes } from "./sans-documents-internes";

describe("sansDocumentsInternes", () => {
  it.each([
    "(source : Axion-IA, Méthodologie implémentations 2026)",
    "(source : Axion-IA, Étude de cas implémentation immobilier 2026)",
    "(source : Axion-IA, Retours participants formations 2026)",
    "(source : Axion-IA, Bilan projets implémentations 2026)",
    "(source : Axion-IA — Programme dirigeants IA v1.3)",
    "(Axion-IA, Module v1.1)",
  ])("retire %s", (parenthese) => {
    expect(sansDocumentsInternes(`<p>La charge baisse ${parenthese}.</p>`)).toBe(
      "<p>La charge baisse.</p>",
    );
  });

  it("ne touche pas les sources externes ni une mention nue", () => {
    const html =
      "<p>Hausse de 12 % (source : Insee, Enquête TIC 2025) et (source Axion-IA) ou (Axion-IA, notre équipe).</p>";
    expect(sansDocumentsInternes(html)).toBe(html);
  });

  it("ne touche ni un lien, ni un attribut", () => {
    const html =
      '<p><a href="/x" title="(source : Axion-IA, Bilan 2026)">Voir (source : Axion-IA, Bilan 2026)</a></p>';
    expect(sansDocumentsInternes(html)).toBe(html);
  });

  it("ne mange pas une phrase ni une parenthèse imbriquée", () => {
    const html = "<p>Avant (voir (Axion-IA, Bilan 2026)) après. Suite (Axion-IA, Bilan).</p>";
    expect(sansDocumentsInternes(html)).toBe("<p>Avant (voir) après. Suite (Axion-IA, Bilan).</p>");
  });

  it("laisse intact un texte sans mention", () => {
    expect(sansDocumentsInternes("")).toBe("");
    expect(sansDocumentsInternes("<p>Rien (ici) 2026.</p>")).toBe("<p>Rien (ici) 2026.</p>");
  });
});
