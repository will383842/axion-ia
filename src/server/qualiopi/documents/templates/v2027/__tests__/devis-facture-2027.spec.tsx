// @vitest-environment node

/**
 * Lots P1 et P2, puis bascule (REFONTE-436) — devis, facture et avoir en charte v2.
 *
 *  1. le TEXTE des v8 et v4 (archivées) est celui des v7 et v3, mêmes données, variante par variante,
 *     aux différences nommées près (les v9 et v5 : `__tests__/devis-facture-v9-contenu.spec.tsx`) ;
 *  2. le rendu réel aboutit ;
 *  3. aucun bleu : aucune couleur écrite en dur, aucune lecture de `charte/v1` ;
 *  4. la bascule est déclarée : interrupteur à « nouvelle ».
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it } from "vitest";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { offreFictive } from "@/server/qualiopi/devis/offre-fixtures.spec-util";
import { vueFormules } from "@/server/qualiopi/devis/vue-formules";
import { DevisPdf as CourantDevis, type DevisData } from "../../devis";
import { FacturePdf as CouranteFacture } from "../../facture";
import { DevisPdf as NouveauDevis } from "../../archives/devis.v8";
import { FacturePdf as NouvelleFacture } from "../../archives/facture.v4";
import { DevisPdf as DevisV7 } from "../../archives/devis.v7";
import { FacturePdf as FactureV3 } from "../../archives/facture.v3";
import { CAS_FACTURE, IDENTITE_FACTURE } from "../../__tests__/facture-cas.spec-util";
import { PDF_V2027 } from "../interrupteur";
import { comparerTexteIdentique } from "./texte-identique";

const DEVIS: DevisData = {
  numero: "AXI-DEV-2026-014",
  dateEmission: "05/11/2026",
  dateValidite: "05/12/2026",
  identite: IDENTITE_FACTURE,
  client: {
    raisonSociale: "SCI Invest Sun",
    siret: "98765432100011",
    adresse: "10 avenue du Client",
  },
  lignes: [{ designation: "Atelier IA — 2 jours", quantite: 1, prixUnitaireHtCents: 280000 }],
  regimeTva: "assujetti",
  tauxTvaStandardPercent: 20,
};

const CAS_DEVIS: ReadonlyArray<readonly [string, DevisData]> = [
  ["classique", DEVIS],
  [
    "conditions particulières, référence, activité, estimation, e-mail",
    {
      ...DEVIS,
      refClient: "BC-2026-77",
      activiteLabel: "Formation",
      client: { ...DEVIS.client, email: "compta@invest-sun.example" },
      conditionsParticulieres: "Ateliers chez le client.\n\nAccès réseau fourni.",
      phrasePrimaute: "Les conditions particulières priment sur les CGV.",
      financementSuggere: "OPCO",
      montantOpcoEstimeCents: 100000,
      resteAChargeCents: 236000,
    },
  ],
  [
    "particulier, exonération, estimation indisponible, copie",
    {
      ...DEVIS,
      estCopie: true,
      regimeTva: "exoneration_261",
      client: { raisonSociale: "Jeanne Martin", estPersonnePhysique: true },
      mentionEstimationIndisponible: "Aucune estimation n'est communiquée.",
    },
  ],
  ["formules", { ...DEVIS, lignes: [], formules: vueFormules(offreFictive()) }],
  [
    "formule retenue par le client",
    {
      ...DEVIS,
      lignes: [],
      formules: vueFormules(offreFictive()),
      choixRetenu: {
        formuleLibelle: "Formule A",
        automatisations: ["Une", "Deux"],
        totalPonctuelHtLisible: "1 000,00 €",
        totalPonctuelTtcLisible: "1 200,00 €",
        recurrent: ["Maintenance : 10,00 € HT par mois"],
        empreinteChoix: "abc123",
      },
    },
  ],
  ["pièce d'essai", { ...DEVIS, numero: "AXI-ESSAI-DEV-2026-001" }],
];

const VARIANTES_FACTURE = [
  ...CAS_FACTURE,
  [
    "spécimen",
    { ...CAS_FACTURE[0]![1], estSpecimen: true, specimenMotif: "Identité incomplète." },
  ] as const,
];

/**
 * Les SEULES différences de texte voulues avec la pièce actuelle (REFONTE-431), une à une. Chacune
 * doit trouver sa cible exactement une fois ; tout le reste doit être identique, mot pour mot.
 */
const RAISON = IDENTITE_FACTURE.raisonSociale;
type Difference = readonly [nom: string, avant: string, apres: string];
const DIFFERENCES_DEVIS: readonly Difference[] = [
  ["zone de signature", "Pour l'organisme", `Pour ${RAISON}`],
];
const DIFFERENCES_FACTURE: readonly Difference[] = [
  [
    "libellé du SIRET, puis catégorie de l'opération",
    `SIRET de l'organisme ${IDENTITE_FACTURE.siret}`,
    `SIRET d'${RAISON} ${IDENTITE_FACTURE.siret} Catégorie de l'opération prestation de services`,
  ],
];

function exigerMemeTexte(
  ancien: React.ReactElement,
  nouveau: React.ReactElement,
  differences: readonly Difference[],
): void {
  const r = comparerTexteIdentique(ancien, nouveau);
  let attendu = r.ancien;
  for (const [nom, avant, apres] of differences) {
    expect(attendu.split(avant), nom).toHaveLength(2);
    attendu = attendu.replace(avant, () => apres);
  }
  expect(r.nouveau).toBe(attendu);
}

describe("devis et facture v2027 — même texte, aux différences nommées près", () => {
  for (const [nom, data] of CAS_DEVIS) {
    it(`devis : ${nom}`, () => {
      exigerMemeTexte(<DevisV7 data={data} />, <NouveauDevis data={data} />, DIFFERENCES_DEVIS);
    });
  }
  for (const [nom, data] of VARIANTES_FACTURE) {
    it(`facture : ${nom}`, () => {
      exigerMemeTexte(
        <FactureV3 data={data} />,
        <NouvelleFacture data={data} />,
        DIFFERENCES_FACTURE,
      );
    });
  }

  it("le rendu réel aboutit", async () => {
    for (const element of [
      <CourantDevis key="d" data={CAS_DEVIS[4]![1]} />,
      <CouranteFacture key="f" data={CAS_FACTURE[1]![1]} />,
    ]) {
      const pdf = await renderPdfToBuffer(element);
      expect(pdf.buffer.subarray(0, 4).toString()).toBe("%PDF");
    }
  }, 60_000);

  it("aucune couleur en dur, aucune lecture de la charte v1 (donc aucun bleu)", () => {
    for (const fichier of [
      "../../devis.tsx",
      "../../facture.tsx",
      "../composition-pieces.tsx",
      "../../../charte/v3/bandeau.tsx",
      "../../../charte/v3/composants.tsx",
    ]) {
      const source = fs.readFileSync(path.join(__dirname, fichier), "utf8");
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/charte\/v1|C\.bleu/);
    }
  });

  it("la bascule est déclarée : devis et facture à la nouvelle version", () => {
    expect(PDF_V2027.devis).toBe("nouvelle");
    expect(PDF_V2027.facture).toBe("nouvelle");
  });
});
