import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  H2_CE_QUE_CA_CHANGE,
  H2_NOTRE_RECOMMANDATION,
  SYSTEM_PROMPT_BASE,
  h2ObligatoiresManquants,
  sourceNommeeDansTexte,
} from "../blog-from-rss";

describe("blog-from-rss — deux H2 fixes", () => {
  it("conforme : les deux intitulés présents (casse, apostrophe, balises tolérées)", () => {
    const html = `<h2>Le contexte</h2><p>a</p><h2 id="x"><strong>Ce que ça change pour vous</strong></h2><p>b</p><h2>NOTRE RECOMMANDATION</h2>`;
    expect(h2ObligatoiresManquants(html)).toEqual([]);
  });

  it("accepte « cela » comme « ça »", () => {
    expect(
      h2ObligatoiresManquants("<h2>Ce que cela change pour vous</h2><h2>Notre recommandation</h2>"),
    ).toEqual([]);
  });

  it("source nommée dans le texte détectée", () => {
    expect(sourceNommeeDansTexte("Selon TechCrunch, X", "techcrunch")).toBe(true);
    expect(sourceNommeeDansTexte("Rien", "TechCrunch")).toBe(false);
    expect(sourceNommeeDansTexte("Rien", null)).toBe(false);
  });

  it("revérification finale : la source est cherchée avant l'ajout des liens et des sources", () => {
    const code = readFileSync(
      join(process.cwd(), "src/server/content-gen/generators/blog-from-rss.ts"),
      "utf8",
    );
    const mesure = code.indexOf("const sourceNommeeFinale = sourceNommeeDansTexte(");
    expect(mesure).toBeGreaterThan(-1);
    expect(mesure).toBeLessThan(code.indexOf("bodyHtml: appendSourcesSection("));
    expect(mesure).toBeLessThan(code.indexOf("bodyHtml: injectInternalLinks("));
  });

  it("signale chaque intitulé absent", () => {
    expect(h2ObligatoiresManquants("<h2>Le contexte</h2>")).toEqual([
      H2_CE_QUE_CA_CHANGE,
      H2_NOTRE_RECOMMANDATION,
    ]);
    expect(h2ObligatoiresManquants("<h2>Notre recommandation</h2>")).toEqual([H2_CE_QUE_CA_CHANGE]);
  });

  it("un h3 ou du texte brut ne compte pas", () => {
    expect(
      h2ObligatoiresManquants("<h3>Ce que ça change pour vous</h3><p>Notre recommandation</p>"),
    ).toHaveLength(2);
  });

  it("la consigne cite les deux H2, nomme et lie la source, sans consigne « ne rien inventer » ajoutée", () => {
    expect(SYSTEM_PROMPT_BASE).toContain("« Ce que ça change pour vous »");
    expect(SYSTEM_PROMPT_BASE).toContain("« Notre recommandation »");
    expect(SYSTEM_PROMPT_BASE).not.toContain("INTERDICTION DE CITER LA SOURCE");
    expect(SYSTEM_PROMPT_BASE).toContain("Les 60 premiers mots disent");
    expect(SYSTEM_PROMPT_BASE).toContain("350 à 600 mots");
    expect(SYSTEM_PROMPT_BASE).toContain("5 questions");
  });
});

describe("blog-from-rss — langage simple pour les dirigeants (F144)", () => {
  it("le prompt contient « au plus 3 termes techniques » et l'interdiction des détails développeurs", () => {
    expect(SYSTEM_PROMPT_BASE).toContain("Au plus 3 termes techniques");
    expect(SYSTEM_PROMPT_BASE).toContain("PAS informaticien");
    expect(SYSTEM_PROMPT_BASE).toMatch(/Interdit : les détails de mise en œuvre pour développeurs/);
    expect(SYSTEM_PROMPT_BASE).toContain("profils d'inférence");
    expect(SYSTEM_PROMPT_BASE).toContain("ne vont ni dans le titre ni dans le chapeau");
  });
});
