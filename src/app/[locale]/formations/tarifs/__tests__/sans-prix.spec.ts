/**
 * R5a (A04, décision n°8) — /formations/tarifs reste en ligne (référencement) mais SANS
 * aucun prix de formation : « sur devis ».
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = readFileSync(
  path.join(process.cwd(), "src/app/[locale]/formations/tarifs/page.tsx"),
  "utf8",
);

describe("/formations/tarifs", () => {
  it("n'importe aucun formateur de montant ni la fourchette de prix du catalogue", () => {
    expect(src).not.toMatch(/formatAmount|getFormationCatalogPriceRange|getFormationV2EntryPrice/);
    expect(src).not.toContain("FORMATION_PRICE_MATRIX");
  });

  it("n'annonce plus de « prix publics » ni de colonne de prix", () => {
    expect(src).not.toMatch(/Prix groupe|Prix publics|prix sont\s+<strong/i);
    expect(src).not.toMatch(/\d[  ]?€/);
  });

  it("garde une méta-description de 158 signes au plus, suffixe Qualiopi compris", () => {
    const m = src.match(/description: `([^`]*)\$\{qualiopiSuffix\}`/);
    expect(m).not.toBeNull();
    const base = (m as RegExpMatchArray)[1]!.replace(
      "${EFFECTIF_PLAGE_FR}",
      "de 2 à 15 stagiaires par session",
    );
    const suffixe = " Financement : solutions indiquées au premier échange.";
    expect((base + suffixe).length).toBeLessThanOrEqual(158);
    expect(base).not.toContain("de de");
  });

  it("dit « sur devis » et envoie vers un premier échange gratuit, sans durée", () => {
    expect(src).toMatch(/sur devis/i);
    expect(src).toContain("/appel");
    expect(src).not.toMatch(/45 min/);
    expect(src).not.toContain("15 minutes");
  });
});
