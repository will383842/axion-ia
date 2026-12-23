// PR N : les pièces comptables (10 ans) ne sont jamais touchées par la purge.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { DUREE_COMPTABLE_ANS } from "../purge-rgpd-regles";

const src = readFileSync(join(__dirname, "..", "purge-rgpd.ts"), "utf8");

describe("pièces comptables intactes", () => {
  it("durée comptable : 10 ans, documentée, jamais utilisée pour purger", () => {
    expect(DUREE_COMPTABLE_ANS).toBe(10);
    expect(src).not.toMatch(/DUREE_COMPTABLE_ANS/);
  });
  it.each([
    "pieceAutofactureApporteur",
    "apporteurVirementCompte",
    "releveMensuelApporteur",
    "commissionApporteur",
  ])("aucune écriture sur %s", (m) => {
    expect(src).not.toMatch(
      new RegExp(`${m}\\.(create|update|updateMany|delete|deleteMany|upsert)\\b`),
    );
  });
  it("la purge n'écrit plus sur aucune pièce : jamais immatriculation, rc_pro, vigilance, autre", () => {
    expect(src).not.toMatch(/pieceApporteur\w*\.(update|updateMany|delete|deleteMany|create)\b/);
    for (const t of ["immatriculation", "rc_pro", "vigilance", "autre"]) {
      expect(src).not.toContain(`"${t}"`);
    }
    expect(src).not.toContain("pieces_kbis");
  });
});
