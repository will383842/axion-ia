// @vitest-environment node

/**
 * REFONTE-481 — le nouveau dessin (devis v9, facture v5) ne perd aucun mot du rendu précédent, et
 * une pièce courte tient sur une page. Comparaison sur le texte extrait des PDF, sans tenir compte
 * de la casse : le slogan passe des capitales de la tête à la phrase du pied.
 */

import React from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { gabaritArchive } from "../archives";
import { DevisPdf } from "../devis";
import { FacturePdf } from "../facture";
import { CAS_DEVIS_481, CAS_FACTURE_481 } from "./pieces-cas-481.spec-util";

async function lire(
  element: React.ReactElement,
): Promise<{ mots: string[]; montants: Set<string>; pages: number }> {
  const buffer = await renderToBuffer(element as React.ReactElement<DocumentProps>);
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  let texte = "";
  for (let p = 1; p <= pdf.numPages; p += 1) {
    for (const item of (await (await pdf.getPage(p)).getTextContent()).items) {
      if ("str" in item) texte += item.str + (item.hasEOL ? "\n" : " ");
    }
  }
  const montants = new Set(
    [...texte.matchAll(/-?\d[\d\s]*,\d{2}\s?€/g)].map((m) => m[0].replace(/\s/g, "")),
  );
  return {
    mots: texte.toUpperCase().split(/\s+/).filter(Boolean),
    montants,
    pages: pdf.numPages,
  };
}

const UNE_PAGE_DEVIS = [
  "1-ligne",
  "3-lignes",
  "adresse-longue",
  "multi-tva-remise",
  "financement",
  "6-chiffres",
  "siret-nda-absents",
  "particulier-franchise",
  "copie",
  "signe",
  "essai",
];
const UNE_PAGE_FACTURE = CAS_FACTURE_481.map(([n]) => n).filter(
  (n) => n !== "12-lignes" && n !== "40-lignes",
);

const FAMILLES = [
  { type: "devis", version: 8, Courant: DevisPdf, cas: CAS_DEVIS_481, unePage: UNE_PAGE_DEVIS },
  {
    type: "facture",
    version: 4,
    Courant: FacturePdf,
    cas: CAS_FACTURE_481,
    unePage: UNE_PAGE_FACTURE,
  },
] as const;

for (const { type, version, Courant, cas, unePage } of FAMILLES) {
  describe(`${type} : nouveau dessin`, () => {
    for (const [nom, data] of cas) {
      it(`${nom} : tous les mots du rendu précédent sont là`, async () => {
        const Ancien = gabaritArchive(type, version) as unknown as React.ComponentType<{
          data: unknown;
        }>;
        const Nouveau = Courant as unknown as React.ComponentType<{ data: unknown }>;
        const avant = await lire(<Ancien data={data} />);
        const apres = await lire(<Nouveau data={data} />);
        const colle = apres.mots.join("");
        const perdus = [...new Set(avant.mots)].filter(
          (m) => !apres.mots.includes(m) && !colle.includes(m),
        );
        expect(perdus).toEqual([]);
        // Aucun montant de plus, aucun de moins.
        expect([...apres.montants].sort()).toEqual([...avant.montants].sort());
        if ((unePage as readonly string[]).includes(nom)) expect(apres.pages, nom).toBe(1);
      }, 60_000);
    }
  });
}
