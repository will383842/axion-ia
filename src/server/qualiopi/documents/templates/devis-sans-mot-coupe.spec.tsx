// @vitest-environment node

/**
 * Devis — aucun mot coupé par un tiret (césure automatique de react-pdf).
 *
 * Le bloc « Conditions particulières » (et les autres paragraphes longs) ne doit
 * jamais couper « interventions », « accompagnement » ou « professionnelle » au
 * milieu avec un tiret en fin de ligne. Le test rend le PDF réel et lit son texte.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { DevisPdf, type DevisData } from "./devis";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import type { OrganismeIdentite } from "../organisme";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

const IDENTITE: OrganismeIdentite = {
  raisonSociale: "Axion-IA SAS",
  nda: "84691234567",
  qualiopi: "",
  siret: "12345678901234",
  adresseSiege: "1 rue de la Paix, 75001 Paris",
  adresseExercice: "1 rue de la Paix, 75001 Paris",
  email: "contact@axion-ia.fr",
  telephone: "+33 1 00 00 00 00",
  site: "https://www.axion-ia.fr",
};

const MOTS = ["interventions", "accompagnement", "professionnelle"];

/** Paragraphes longs : chaque mot long tombe, selon la ligne, en fin de ligne. */
function paragraphe(decalage: number): string {
  const mots: string[] = [];
  for (let i = 0; i < 14; i++) {
    mots.push("de".repeat((i + decalage) % 4 === 0 ? 2 : 1), MOTS[(i + decalage) % MOTS.length]!);
  }
  return `Les ${mots.join(" ")} restent facturées selon le barème en vigueur.`;
}

function devis(extra: Partial<DevisData> = {}): DevisData {
  return {
    numero: "AXI-DEV-2026-001",
    dateEmission: "06/06/2026",
    dateValidite: "06/07/2026",
    identite: IDENTITE,
    client: { raisonSociale: "Acme SAS", siret: "98765432100011", adresse: "10 avenue des Champs" },
    lignes: [{ designation: "Atelier IA", quantite: 1, prixUnitaireHtCents: 280000 }],
    regimeTva: "assujetti",
    ...extra,
  };
}

async function texteDuPdf(d: DevisData): Promise<string> {
  const { buffer } = await renderPdfToBuffer(React.createElement(DevisPdf, { data: d }));
  const { getDocumentProxy, extractText } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

describe("DevisPdf — aucun mot coupé par un tiret", () => {
  const conditions = [0, 1, 2, 3, 5, 7].map(paragraphe).join("\n\n");

  it("aucune césure en fin de ligne dans les conditions particulières", async () => {
    const text = await texteDuPdf(devis({ conditionsParticulieres: conditions }));
    // Césure automatique = une lettre, un tiret, puis un retour à la ligne.
    expect(text).not.toMatch(/\p{L}-\s*\n\s*\p{L}/u);
    // Et aucun fragment de nos mots longs ne subsiste hors du mot entier.
    const plat = text.replace(/\s+/g, " ");
    for (const mot of MOTS) {
      expect(plat).toContain(mot);
      expect(plat).not.toMatch(new RegExp(`${mot.slice(0, 5)}\\p{L}*- `, "u"));
    }
  }, 60_000);

  it("les caractères invisibles (U+00AD, U+200B, U+FEFF) sont retirés, les sauts voulus gardés", async () => {
    const sale =
      "inter\u00ADventions accompa\u200Bgnement\uFEFF profession\u00ADnelle\n\nSecond paragraphe.";
    const text = (await texteDuPdf(devis({ conditionsParticulieres: sale }))).replace(/\s+/g, " ");
    expect(text).toContain("interventions accompagnement professionnelle");
    expect(text).toContain("Second paragraphe.");
    expect(text).not.toMatch(/[\u00AD\u200B\uFEFF]/);
  }, 60_000);

  it("le gabarit n'utilise que la césure locale, jamais la globale", () => {
    const dossier = join(process.cwd(), "src/server/qualiopi/documents/templates");
    for (const f of ["devis.tsx", "facture.tsx"]) {
      const src = readFileSync(join(dossier, f), "utf8");
      expect(src).not.toContain("registerHyphenationCallback");
      expect(src).toContain("hyphenationCallback");
    }
  });
});
