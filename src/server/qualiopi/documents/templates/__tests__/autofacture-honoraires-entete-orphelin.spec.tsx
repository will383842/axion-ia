// @vitest-environment node

/**
 * Recette lot 2, D5 : sur l'autofacture PDF, l'en-tête du tableau « Détail des honoraires » ne reste jamais
 * seul en bas de page (la ligne et les totaux se retrouvaient seuls en page 2). Vérifié sur le PDF RÉEL :
 * on fait glisser la fin de page 1 en allongeant l'encart de mandat, ligne après ligne, et on lit chaque page.
 * Aucun montant ne change : le test relit aussi le total.
 */

import React from "react";
import { pdf } from "@react-pdf/renderer";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { AutofactureHonorairesPdf, type AutofactureData } from "../autofacture-honoraires";

const base: AutofactureData = {
  numero: "AXI-APP-2026-0010",
  dateEmission: "21 décembre 2026",
  dateEcheance: "20 janvier 2027",
  contestationAvant: "29 décembre 2026",
  periodeLabel: "commissions exigibles au 21 décembre 2026",
  sousTraitant: {
    nom: "Apporteur Fictif",
    siret: "12345678900012",
    numeroTvaIntracom: null,
    adresseProfessionnelle: "1 rue de Paris, 75001 Paris",
    email: null,
  },
  identite: { raisonSociale: "AXION IA SAS" } as AutofactureData["identite"],
  lignes: [{ designation: "Commission d'apport", montantHtCents: 45_000 }],
  regimeHonoraires: "franchise_293b",
  presentation: "apporteur",
};

async function pages(d: Partial<AutofactureData>): Promise<string[]> {
  const stream = await pdf(
    React.createElement(AutofactureHonorairesPdf, { data: { ...base, ...d } }),
  ).toBuffer();
  const morceaux: Buffer[] = [];
  await new Promise<void>((ok, ko) => {
    stream.on("data", (m: Buffer | Uint8Array) =>
      morceaux.push(Buffer.isBuffer(m) ? m : Buffer.from(m)),
    );
    stream.on("end", () => ok());
    stream.on("error", ko);
  });
  const { extractText, getDocumentProxy } = await import("unpdf");
  const doc = await getDocumentProxy(new Uint8Array(Buffer.concat(morceaux)));
  const { text } = await extractText(doc, { mergePages: false });
  return (Array.isArray(text) ? text : [text]).map((t) => t.replace(/\s+/g, " ").trim());
}

describe("autofacture PDF : l'en-tête du tableau n'est jamais orphelin", () => {
  it("à toute longueur de l'encart, l'en-tête « Désignation Montant HT » a sa première ligne sur la même page", async () => {
    let vuDeuxPages = false;
    for (let n = 0; n <= 30; n++) {
      const mandat = Array.from({ length: n }, (_, i) => `Ligne ${i + 1} du mandat.`).join("\n");
      const p = await pages(n === 0 ? {} : { mandatReference: mandat });
      if (p.length > 1) vuDeuxPages = true;
      // Une page qui porte l'en-tête « Désignation Montant HT » porte aussi au moins une ligne du tableau.
      p.forEach((t, i) => {
        if (/Désignation Montant HT/.test(t))
          expect(t, `n=${n}, page ${i + 1}`).toContain("Commission d'apport");
      });
      // Aucun montant ne change.
      expect(p.join(" ")).toContain("450,00");
    }
    // La balayage a bien franchi un saut de page : sinon il ne prouve rien.
    expect(vuDeuxPages).toBe(true);
  }, 120_000);
});
