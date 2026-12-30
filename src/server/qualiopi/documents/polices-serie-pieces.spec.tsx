// @vitest-environment node
/**
 * Vraies pièces rendues EN SÉRIE dans un même processus : le texte de chacune doit être celui de
 * son rendu seul, polices rechargées à neuf (REFONTE-437). Données fictives.
 */
import React from "react";
import { describe, it, expect, beforeAll } from "vitest";
import { Font, renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { extractText, getDocumentProxy } from "unpdf";
import { registerQualiopiPdfFonts } from "./fonts";
import { QUALIOPI_BRAND_FONTS } from "@/server/qualiopi/brand/brand-tokens";
import { AttestationPdf } from "./templates/attestation";
import { ConventionPdf } from "./templates/convention";
import { DevisPdf } from "./templates/devis";
import { FacturePdf } from "./templates/facture";
import { KitOpcoPdf } from "./templates/kit-opco";
import { ProgrammeFormationPdf } from "./templates/programme-formation";
import { ReglementInterieurPdf } from "./templates/reglement-interieur";
import { SatisfactionPdf } from "./templates/satisfaction";
import { CAS_DOCUMENTS, IDENTITE } from "./templates/__tests__/fixtures-documents-formation";
import { CAS_FACTURE } from "./templates/__tests__/facture-cas.spec-util";

type Piece = React.ReactElement<DocumentProps>;

const casFormation = (nom: string, gabarit: unknown): Piece =>
  CAS_DOCUMENTS.find((c) => c.nom === nom)!.rendre(gabarit as React.ComponentType<never>);

const facture = CAS_FACTURE[0]![1];

const PIECES: ReadonlyArray<readonly [string, Piece]> = [
  ["programme de formation", casFormation("programme", ProgrammeFormationPdf)],
  [
    "règlement intérieur",
    <ReglementInterieurPdf
      key="ri"
      identite={IDENTITE}
      data={{ numero: "AXI-DOC-2026-060", dateVersion: "05/11/2026" }}
    />,
  ],
  [
    "kit OPCO",
    <KitOpcoPdf
      key="kit"
      data={{
        numero: "AXI-DOC-2026-061",
        dateEmission: "05/11/2026",
        identite: IDENTITE,
        nomOpco: "OPCO Atlas",
        numeroDossier: "PC-2026-0042",
        intituleFormation: "IA pour bien commencer",
        dateDebut: "02/12/2026",
        dateFin: "03/12/2026",
        ventilation: [],
        totalPrisEnChargeCents: 140000,
        totalResteAChargeCents: 0,
      }}
    />,
  ],
  [
    "satisfaction",
    <SatisfactionPdf
      key="sat"
      identite={IDENTITE}
      data={{
        numero: "AXI-DOC-2026-062",
        intituleFormation: "IA pour bien commencer",
        dateSession: "02/12/2026",
      }}
    />,
  ],
  [
    "convention",
    <ConventionPdf
      key="conv"
      identite={IDENTITE}
      data={{
        numero: "AXI-DOC-2026-063",
        client: {
          raisonSociale: "SCI Invest Sun",
          siret: "98765432100011",
          adresse: "10 avenue du Client, 42000 Saint-Étienne",
          contact: "Gérante",
        },
        intitule: "IA pour l'immobilier",
        objectifs: ["Utiliser l'IA générative au quotidien", "Automatiser des tâches"],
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
      }}
    />,
  ],
  [
    "devis",
    <DevisPdf
      key="devis"
      data={{
        numero: "AXI-DEV-2026-014",
        dateEmission: "05/11/2026",
        dateValidite: "05/12/2026",
        identite: IDENTITE,
        client: {
          raisonSociale: "SCI Invest Sun",
          siret: "98765432100011",
          adresse: "10 avenue du Client",
        },
        lignes: [{ designation: "Atelier IA — 2 jours", quantite: 1, prixUnitaireHtCents: 280000 }],
        regimeTva: "assujetti",
        tauxTvaStandardPercent: 20,
      }}
    />,
  ],
  ["facture", <FacturePdf key="fact" data={facture} />],
  ["attestation", casFormation("attestation", AttestationPdf)],
];

async function texteDe(piece: Piece): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(await renderToBuffer(piece)));
  const { text } = await extractText(pdf, { mergePages: true });
  return text.replace(/\s+/g, " ").trim();
}

beforeAll(() => registerQualiopiPdfFonts());

/** Polices rechargées à neuf. `Font.reset()` seul garde la promesse de chargement : rien ne recharge. */
function policesNeuves() {
  const familles = Font.getRegisteredFonts();
  // Les familles de marque seulement : la police de secours du moteur ne se recharge pas.
  for (const nom of Object.values(QUALIOPI_BRAND_FONTS)) {
    for (const source of familles[nom]!.sources as unknown as Array<Record<string, unknown>>) {
      source.data = null;
      source.loadResultPromise = null;
    }
  }
}

describe("huit pièces en série, aller puis retour", () => {
  it("chaque pièce se relit comme à son rendu seul", async () => {
    const seules = new Map<string, string>();
    for (const [nom, piece] of PIECES) {
      policesNeuves(); // comme dans un processus neuf
      seules.set(nom, await texteDe(piece));
      expect(seules.get(nom)!.length).toBeGreaterThan(200);
    }
    policesNeuves();
    for (const [nom, piece] of [...PIECES, ...[...PIECES].reverse()]) {
      expect(await texteDe(piece), nom).toBe(seules.get(nom));
    }
  }, 240_000);
});
