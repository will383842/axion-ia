// @vitest-environment node

/**
 * REFONTE-436 — devis, facture et avoir rendus à la suite d'un programme de formation et d'une
 * convention, dans un même processus : leur texte est le même, lettre pour lettre, qu'avant.
 */

import React from "react";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { collectPdfTextNormalized } from "@/server/qualiopi/documents/collect-pdf-text";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { ConventionPdf } from "../../convention";
import { ProgrammeFormationPdf } from "../../programme-formation";
import { DevisPdf, type DevisData } from "../../devis";
import { FacturePdf } from "../../facture";
import { CAS_FACTURE, IDENTITE_FACTURE } from "../../__tests__/facture-cas.spec-util";
import { CAS_DOCUMENTS } from "../../__tests__/fixtures-documents-formation";

async function texte(element: React.ReactElement): Promise<string> {
  const { buffer } = await renderPdfToBuffer(element);
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  let sortie = "";
  for (let p = 1; p <= pdf.numPages; p += 1) {
    for (const item of (await (await pdf.getPage(p)).getTextContent()).items) {
      if ("str" in item) sortie += item.str;
    }
  }
  return sortie.replace(/\s+/g, "");
}

const DEVIS: DevisData = {
  numero: "AXI-DEV-2026-014",
  dateEmission: "05/11/2026",
  dateValidite: "05/12/2026",
  identite: IDENTITE_FACTURE,
  client: { raisonSociale: "Élévation & Émargement", adresse: "10 avenue du Client" },
  lignes: [{ designation: "Atelier IA — 2 jours", quantite: 1, prixUnitaireHtCents: 280000 }],
  regimeTva: "assujetti",
  tauxTvaStandardPercent: 20,
};

const PIECES: ReadonlyArray<readonly [string, React.ReactElement]> = [
  ["devis", <DevisPdf key="d" data={DEVIS} />],
  ["facture", <FacturePdf key="f" data={CAS_FACTURE[1]![1]} />],
  ["avoir", <FacturePdf key="a" data={CAS_FACTURE[3]![1]} />],
];

const CONVENTION = {
  numero: "AXI-DOC-2026-050",
  client: {
    raisonSociale: "SCI Invest Sun",
    siret: "98765432100011",
    adresse: "10 avenue du Client, 42000 Saint-Étienne",
    contact: "Gérante",
  },
  intitule: "IA pour l'immobilier",
  objectifs: ["Utiliser l'IA générative au quotidien"],
  publicVise: "Dirigeants et collaborateurs",
  dureeHeures: 7,
  dateDebut: "15/11/2026",
  dateFin: "15/11/2026",
  modalite: "Présentiel",
  lieu: "Saint-Étienne",
  effectif: 2,
  stagiairesNommes: ["Camille Durand", "Alex Martin"],
  prixHt: 1400,
  acomptePercent: 30,
  dateConvention: "05/11/2026",
} as React.ComponentProps<typeof ConventionPdf>["data"];

describe("devis, facture et avoir en série avec d'autres pièces", () => {
  it("aucune lettre perdue après un programme et une convention", async () => {
    const seuls: string[] = [];
    for (const [, element] of PIECES) seuls.push(await texte(element));

    const programme = CAS_DOCUMENTS.find((c) => /programme/i.test(c.nom))!;
    await texte(programme.rendre(ProgrammeFormationPdf as never));
    await texte(<ConventionPdf data={CONVENTION} identite={IDENTITE_FACTURE} />);

    for (const [i, [nom, element]] of PIECES.entries()) {
      const apres = await texte(element);
      expect(apres, nom).toBe(seuls[i]);
      // Et le texte attendu est là en entier, pas seulement « comme avant ».
      for (const mot of collectPdfTextNormalized(element).split(" ")) {
        if (/^\p{L}{6,}$/u.test(mot))
          expect(apres.toUpperCase(), `${nom} : ${mot}`).toContain(mot.toUpperCase());
      }
    }
  }, 120_000);
});
