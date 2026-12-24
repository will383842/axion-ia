/**
 * Une facture et son avoir arrondissent le HT d'une ligne de la MÊME façon : à un demi-centime,
 * `Math.round` monte vers +∞ et l'avoir différait d'un centime. Montants fictifs.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import React from "react";
import { describe, expect, it } from "vitest";

import { collectPdfTextNormalized } from "@/server/qualiopi/documents/collect-pdf-text";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { FacturePdf, type LigneFacture } from "@/server/qualiopi/documents/templates/facture";
import {
  computeTotauxFacture,
  htLigneCents,
  type TotauxFacture,
} from "@/server/qualiopi/legal/tva";

import { genererXmlCII } from "./e-invoicing/cii";
import { construireLignesAvoir, planifierFacturationDevis } from "./facture-libre-pur";
import {
  factureEteinteParAvoir,
  factureEteinteSansPaiement,
  factureVivante,
} from "./facture-vivante";

const totaux = (lignes: LigneFacture[]): TotauxFacture =>
  computeTotauxFacture(lignes, "assujetti", 20);

/** 1,5 × 333,33 € = 499,995 € : un demi-centime exact. */
const ligne = (tauxTvaPercent: number): LigneFacture => ({
  designation: "Prestation fictive",
  quantite: 1.5,
  prixUnitaireHtCents: 33_333,
  tauxTvaPercent,
});

const PLUSIEURS: LigneFacture[] = [
  { designation: "Ligne A", quantite: 1.5, prixUnitaireHtCents: 33_333 },
  { designation: "Ligne B", quantite: 0.29, prixUnitaireHtCents: 50 },
  { designation: "Ligne C", quantite: 2.5, prixUnitaireHtCents: 4_441 },
];

const xml = (lignes: LigneFacture[], estAvoir: boolean): string =>
  genererXmlCII({
    numero: "FICTIF-1",
    estAvoir,
    dateEmission: new Date("2026-01-15T00:00:00Z"),
    vendeur: { nom: "Vendeur fictif", paysCode: "FR" },
    acheteur: { nom: "Acheteur fictif", paysCode: "FR" },
    lignes,
    regimeTva: "assujetti",
    tauxTvaStandardPercent: 20,
  });

const centimes = (document: string, balise: string): number[] =>
  [...document.matchAll(new RegExp(`<ram:${balise}>([^<]+)</ram:${balise}>`, "g"))].map((m) =>
    Math.round(Number(m[1]) * 100),
  );

describe("facture et avoir exactement opposés", () => {
  for (const taux of [20, 10, 5.5]) {
    it(`prix négatif (avoir total tel que construit), TVA ${taux} %`, () => {
      const facture = totaux([ligne(taux)]);
      const avoir = totaux(construireLignesAvoir([ligne(taux)], undefined, "motif fictif"));
      expect(facture.totalHtCents).toBe(50_000);
      expect(avoir.totalHtCents).toBe(-facture.totalHtCents);
      expect(avoir.totalTvaCents).toBe(-facture.totalTvaCents);
      expect(avoir.totalTtcCents).toBe(-facture.totalTtcCents);
    });

    it(`quantité négative (-1,5), TVA ${taux} %`, () => {
      const facture = totaux([ligne(taux)]);
      const avoir = totaux([{ ...ligne(taux), quantite: -1.5 }]);
      expect(avoir.totalHtCents).toBe(-facture.totalHtCents);
      expect(avoir.totalTvaCents).toBe(-facture.totalTvaCents);
      expect(avoir.totalTtcCents).toBe(-facture.totalTtcCents);
    });
  }
});

describe("lignes affichées et total HT", () => {
  const avoirLignes = construireLignesAvoir(PLUSIEURS, undefined, "motif fictif");

  for (const [nom, lignes] of [
    ["facture", PLUSIEURS],
    ["avoir", avoirLignes],
  ] as const) {
    it(`${nom} : somme des lignes = total HT`, () => {
      const somme = lignes.reduce((acc, l) => acc + htLigneCents(l), 0);
      expect(somme).toBe(totaux([...lignes]).totalHtCents);
    });
  }

  it("PDF d'un avoir 1,5 × -333,33 € : la ligne et le total HT affichent -500,00 €", () => {
    const identite: OrganismeIdentite = {
      raisonSociale: "Organisme fictif",
      nda: "00000000000",
      qualiopi: "FICTIF",
      siret: "00000000000000",
      adresseSiege: "1 rue Fictive",
      adresseExercice: "1 rue Fictive",
      email: "contact@example.test",
      telephone: "+33 1 00 00 00 00",
      site: "https://example.test",
    };
    const texte = collectPdfTextNormalized(
      React.createElement(FacturePdf, {
        data: {
          numero: "FICTIF-1",
          dateEmission: "15/01/2026",
          dateEcheance: "15/01/2026",
          identite,
          client: { raisonSociale: "Client fictif", adresse: "2 rue Fictive" },
          lignes: [{ ...ligne(20), prixUnitaireHtCents: -33_333 }],
          regimeTva: "assujetti",
          estAvoir: true,
          avoirSurNumero: "FICTIF-0",
          motifAvoir: "motif fictif",
        },
      }),
    );
    // Au moins deux fois : la colonne de la ligne et le total HT.
    expect(texte.split("-500,00 €").length - 1).toBeGreaterThanOrEqual(2);
    expect(texte).not.toContain("-499,99");
  });

  it("XML CII d'un avoir décimal : somme des lignes = total HT, opposé à la facture", () => {
    const avoir = xml(avoirLignes, true);
    const facture = xml(PLUSIEURS, false);
    // La dernière occurrence de `LineTotalAmount` est le total de l'en-tête, pas une ligne.
    const lignesXml = centimes(avoir, "LineTotalAmount").slice(0, -1);
    const somme = lignesXml.reduce((a, b) => a + b, 0);
    const bases = centimes(avoir, "BasisAmount").reduce((a, b) => a + b, 0);
    expect(somme).toBe(bases);
    expect(somme).toBe(totaux(avoirLignes).totalHtCents);
    expect(lignesXml).toHaveLength(avoirLignes.length);
    expect(centimes(avoir, "LineTotalAmount")).toEqual(
      centimes(facture, "LineTotalAmount").map((c) => -c),
    );
  });
});

describe("la facture dont l'avoir total porte sur une quantité décimale est éteinte", () => {
  const f = totaux([ligne(20)]);
  const a = totaux(construireLignesAvoir([ligne(20)], undefined, "motif fictif"));
  const avoir = {
    statut: "emise",
    montantHtCents: a.totalHtCents,
    montantTvaCents: a.totalTvaCents,
    montantTtcCents: a.totalTtcCents,
  };
  const facture = {
    statut: "emise",
    montantHtCents: f.totalHtCents,
    montantTvaCents: f.totalTvaCents,
    montantTtcCents: f.totalTtcCents,
    avoirs: [avoir],
    payments: [],
  };

  it("par les trois lectures de facture-vivante", () => {
    expect(factureVivante(facture)).toBe(false);
    expect(factureEteinteSansPaiement(facture)).toBe(true);
    expect(factureEteinteParAvoir(facture)).toBe(true);
  });
});

describe("montants positifs inchangés", () => {
  it("même résultat que Math.round sur un balayage de quantités et de prix", () => {
    const ecarts: Array<[number, number]> = [];
    for (let q = 1; q <= 1_000; q++) {
      for (let prix = 0; prix <= 2_000; prix++) {
        const quantite = q / 100;
        const obtenu = htLigneCents({ quantite, prixUnitaireHtCents: prix });
        if (!Object.is(obtenu, Math.round(quantite * prix))) ecarts.push([quantite, prix]);
      }
    }
    expect(ecarts).toEqual([]);
  });

  it("jamais -0", () => {
    expect(Object.is(htLigneCents({ quantite: 1, prixUnitaireHtCents: -0 }), 0)).toBe(true);
    expect(Object.is(htLigneCents({ quantite: 0.001, prixUnitaireHtCents: -1 }), 0)).toBe(true);
    expect(Object.is(htLigneCents({ quantite: -1.5, prixUnitaireHtCents: 0 }), 0)).toBe(true);
  });
});

describe("échéancier d'un devis à remise décimale", () => {
  it("le total planifié est le total de la facture", () => {
    const lignesDevis: LigneFacture[] = [
      { designation: "Prestation fictive", quantite: 1, prixUnitaireHtCents: 100_000 },
      { designation: "Remise fictive", quantite: 1.5, prixUnitaireHtCents: -33_333 },
    ];
    const plan = planifierFacturationDevis({
      lignesDevis,
      facturesLiees: [],
      devisNumero: "FICTIF-DEV-1",
      acomptePercent: 100,
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(totaux(plan.lignes).totalHtCents).toBe(totaux(lignesDevis).totalHtCents);
  });
});

describe("garde : l'ancien calcul ne revient pas", () => {
  const FICHIERS = [
    "src/server/qualiopi/legal/tva.ts",
    "src/server/qualiopi/financements/e-invoicing/cii.ts",
    "src/server/qualiopi/financements/facture-libre-pur.ts",
    "src/server/actions/qualiopi/facturation-hub.ts",
    "src/app/[locale]/(admin)/[adminPrefix]/qualiopi/facturation/[id]/page.tsx",
  ];
  // Les deux ordres du produit.
  const PRODUIT =
    /(?:quantite\s*\*\s*[\w.]*prixUnitaireHtCents|prixUnitaireHtCents\s*\*\s*[\w.]*quantite)/;

  for (const fichier of FICHIERS) {
    it(fichier, () => {
      const code = readFileSync(join(process.cwd(), fichier), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .replace(/^\s*\/\/.*$/gm, " ");
      // tva.ts porte LE produit, dans `htLigneCents` : seul `Math.round` y est refusé.
      const interdit = fichier.endsWith("legal/tva.ts")
        ? new RegExp(`Math\\.round\\(\\s*[\\w.]*${PRODUIT.source}`)
        : PRODUIT;
      expect(code).not.toMatch(interdit);
    });
  }
});
