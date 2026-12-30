// @vitest-environment node

/**
 * Interrupteur PDF v2027 — au socle (P0), tout est « ancienne » : rien ne change pour un destinataire.
 * La PR de bascule d'une famille (PB, sur oui écrit de Williams) met à jour la liste ci-dessous.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FAMILLES_PDF_2027, PDF_V2027, pdfNouveau } from "../interrupteur";

/** Familles basculées en « nouvelle ». Vide au socle ; une PB y ajoute SA famille, avec le oui écrit. */
// Devis et facture : accord de Will du 29/12/2026 (REFONTE-436).
const BASCULEES: readonly string[] = ["devis", "facture"];

describe("interrupteur PDF v2027", () => {
  it("une clé par lot du plan (P1 à P6c), sans clé apporteur (P5, zone d'une autre session)", () => {
    expect([...FAMILLES_PDF_2027].sort()).toEqual(
      [
        "attestations",
        "cgv-guides",
        "contrats",
        "conventions",
        "devis",
        "evaluations",
        "facture",
        "formation",
      ].sort(),
    );
  });

  it("toutes les clés sont « ancienne » (hors familles basculées sur décision)", () => {
    for (const famille of FAMILLES_PDF_2027) {
      expect(PDF_V2027[famille], famille).toBe(
        BASCULEES.includes(famille) ? "nouvelle" : "ancienne",
      );
    }
  });

  it("éteint : jamais la v2027, ni sans contexte, ni avec un aperçu absent ou faux", () => {
    for (const famille of FAMILLES_PDF_2027.filter((f) => !BASCULEES.includes(f))) {
      expect(pdfNouveau(famille)).toBe(false);
      expect(pdfNouveau(famille, {})).toBe(false);
      expect(pdfNouveau(famille, { apercu: false })).toBe(false);
    }
  });

  it("l'aperçu demandé par l'appelant (admin) rend la v2027", () => {
    for (const famille of FAMILLES_PDF_2027)
      expect(pdfNouveau(famille, { apercu: true })).toBe(true);
  });

  it("le fichier n'importe rien et ne lit ni environnement, ni cookie, ni session", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/qualiopi/documents/templates/v2027/interrupteur.ts"),
      "utf8",
    ).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(src).not.toMatch(/^\s*import\s/m);
    expect(src).not.toMatch(/process\.env|cookies\(|auth\(|headers\(/);
  });

  it("aucun gabarit actuel n'importe l'interrupteur ni le dossier v2027 (rien n'est branché)", () => {
    const racine = join(process.cwd(), "src/server/qualiopi/documents/templates");
    // `devis.tsx` et `facture.tsx` sont basculés : ils portent la charte v2.
    const gabarits = [
      "convention.tsx",
      "attestation.tsx",
      "convocation.tsx",
      "programme-formation.tsx",
    ];
    for (const g of gabarits) {
      const src = readFileSync(join(racine, g), "utf8");
      expect(src, g).not.toMatch(/v2027|charte\/v2/);
    }
  });
});
