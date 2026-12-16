import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  SEUIL_DEVIS_DEDUCTION_EUR,
  SEUIL_REMBOURSEMENT_EUR,
  seuilGarantieEur,
} from "@/content/journee-ia-commun";
import { formatAmount } from "@/content/pricing";

/**
 * Garde R7 (tests/e2e/prix-publics.spec.ts) : l'exception du 11/12/2026 écrit « 10 000 € » et
 * « au moins 5 000 € HT » en littéral. Ce test les relie aux constantes de contenu.
 */
describe("exception R7 : seuils du remboursement et de la déduction", () => {
  const source = readFileSync(resolve(process.cwd(), "tests/e2e/prix-publics.spec.ts"), "utf8");

  it("le littéral de l'exception est le seuil de remboursement de la règle unique (10 000 € HT par an)", () => {
    expect(SEUIL_REMBOURSEMENT_EUR).toBe(10000);
    expect(seuilGarantieEur()).toBe(SEUIL_REMBOURSEMENT_EUR);
    const litteral = "10 000 €";
    const formate = formatAmount(seuilGarantieEur(), "fr").replace(/\s/g, " ");
    // formatAmount ajoute « HT » : seul le montant porte l'exception.
    expect(formate.startsWith(litteral)).toBe(true);
    expect(source).toContain(`(?<![\\d.,])${litteral}/g`);
  });

  it("le littéral de la condition de déduction suit SEUIL_DEVIS_DEDUCTION_EUR", () => {
    expect(SEUIL_DEVIS_DEDUCTION_EUR).toBe(5000);
    expect(source).toContain("intégration d(?:’|'|&#x27;|&#39;|\\\\+u2019)au moins");
    expect(source).toContain("mise en place atteint au moins) 5 000 € HT/g");
  });
});
