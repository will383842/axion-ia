// @vitest-environment node

/**
 * REFONTE-431 — devis, facture et avoir v2027 : sur le PDF RÉEL, aucune ligne ne finit au milieu
 * d'un mot.
 *
 * Les versions précédentes (charte v1) sont rendues D'ABORD, dans le même processus : c'est ce qui abîme la police
 * partagée (voir `composition-pieces.tsx`), comme sur un serveur qui enchaîne les documents.
 */

import React from "react";
import { getDocumentProxy } from "unpdf";
import { beforeAll, describe, expect, it } from "vitest";
import { collectPdfTextNormalized } from "@/server/qualiopi/documents/collect-pdf-text";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { LEGAL_MENTIONS } from "@/server/qualiopi/legal/legal-mentions";
import { DevisPdf as NouveauDevis, type DevisData } from "../../devis";
import { FacturePdf as NouvelleFacture } from "../../facture";
import { DevisPdf as DevisV7 } from "../../archives/devis.v7";
import { FacturePdf as FactureV3 } from "../../archives/facture.v3";
import { CAS_FACTURE, IDENTITE_FACTURE } from "../../__tests__/facture-cas.spec-util";

const DEVIS: DevisData = {
  numero: "AXI-DEV-2026-014",
  dateEmission: "05/11/2026",
  dateValidite: "05/12/2026",
  identite: IDENTITE_FACTURE,
  client: {
    raisonSociale: "SCI Invest Sun",
    siret: "98765432100011",
    adresse: "10 avenue du Client, 75008 Paris",
    email: "compta@invest-sun.example",
  },
  lignes: [{ designation: "Atelier IA — 2 jours", quantite: 1, prixUnitaireHtCents: 280000 }],
  regimeTva: "assujetti",
  tauxTvaStandardPercent: 20,
};

const AVOIR = CAS_FACTURE.find(([nom]) => nom.startsWith("avoir"))![1];
const FACTURE = CAS_FACTURE[1]![1];
const EXONEREE = CAS_FACTURE.find(([, d]) => d.regimeTva !== "assujetti")![1];

const PIECES: ReadonlyArray<readonly [string, React.ReactElement]> = [
  ["devis formation", <NouveauDevis key="1" data={{ ...DEVIS, activiteLabel: "Formation" }} />],
  [
    "devis hors formation",
    <NouveauDevis
      key="2"
      data={{
        ...DEVIS,
        conditionsParticulieres:
          "Accompagnement professionnel chez le client, disponibilité des interlocuteurs et accès au réseau fournis avant le démarrage des automatisations.",
      }}
    />,
  ],
  ["facture", <NouvelleFacture key="3" data={FACTURE} />],
  ["facture exonérée", <NouvelleFacture key="4" data={EXONEREE} />],
  ["avoir", <NouvelleFacture key="5" data={AVOIR} />],
];

const sansBlancs = (t: string): string => t.replace(/\s+/g, "");

/** Lignes du PDF, telles que le moteur les a posées. */
async function lignesDuPdf(element: React.ReactElement): Promise<string[]> {
  const { buffer } = await renderPdfToBuffer(element);
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const lignes: string[] = [];
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const { items } = await (await pdf.getPage(p)).getTextContent();
    let ligne = "";
    for (const item of items) {
      if (!("str" in item)) continue;
      ligne += item.str;
      if (item.hasEOL) {
        lignes.push(ligne);
        ligne = "";
      }
    }
    lignes.push(ligne);
  }
  return lignes.map((l) => l.trim()).filter(Boolean);
}

/**
 * Chaque mot du texte source qui n'est retrouvé ENTIER sur aucune ligne, alors qu'il est à cheval
 * sur deux lignes consécutives : la coupure fautive, nommée « fin | début ».
 */
function motsCoupes(source: string, lignes: readonly string[]): string[] {
  const mots = new Set(source.split(/\s+/).filter((m) => m.length > 1));
  const coupures: string[] = [];
  for (let i = 0; i + 1 < lignes.length; i += 1) {
    const fin = lignes[i]!.split(/\s+/).at(-1)!.replace(/-$/, "");
    const debut = lignes[i + 1]!.split(/\s+/)[0]!;
    // Un extracteur peut coller les mots d'une ligne serrée : on compare la fin et le début.
    for (const mot of mots) {
      for (let k = 1; k < mot.length; k += 1) {
        const avant = mot.slice(0, k);
        const apres = mot.slice(k);
        if (fin.endsWith(avant) && debut.startsWith(apres) && !mots.has(fin) && !mots.has(debut)) {
          coupures.push(`${fin} | ${debut}`);
        }
      }
    }
  }
  return [...new Set(coupures)];
}

describe("devis, facture et avoir v2027 — aucun mot coupé en fin de ligne", () => {
  beforeAll(async () => {
    await renderPdfToBuffer(<DevisV7 data={DEVIS} />);
    await renderPdfToBuffer(<FactureV3 data={FACTURE} />);
  }, 60_000);

  for (const [nom, element] of PIECES) {
    it(
      nom,
      async () => {
        const lignes = await lignesDuPdf(element);
        expect(motsCoupes(collectPdfTextNormalized(element), lignes)).toEqual([]);
        // Sur la facture entre professionnels : aucune lettre perdue ni trait de césure ajouté.
        if (nom === "facture") {
          const tout = sansBlancs(lignes.join(" "));
          for (const mention of [
            LEGAL_MENTIONS.facturePenalitesRetard,
            LEGAL_MENTIONS.factureIndemniteRecouvrement,
            LEGAL_MENTIONS.factureEscompte,
          ]) {
            expect(tout).toContain(sansBlancs(mention));
          }
        }
      },
      60_000,
    );
  }
});
