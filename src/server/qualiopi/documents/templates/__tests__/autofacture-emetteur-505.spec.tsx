// @vitest-environment node

/** REFONTE-505 : sur une autofacture, l'émetteur est le fournisseur, pas Axion-IA.com. */
import React from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { AutofactureHonorairesPdf, type AutofactureData } from "../autofacture-honoraires";
import { APPORTEUR, CAS_AUTOFACTURE } from "./autofacture-cas.spec-util";

/** Nom de 90 caractères, adresse sur trois lignes, SIRET complet. */
const NOM =
  "Coopérative artisanale des métiers du numérique de la Haute-Loire, et du Forez réunis SCOP";
const ADRESSE = "Bâtiment B, escalier 3\n1245 boulevard de la Liberté\n42100 Saint-Étienne";
const SIRET = "12345678900012";

const AVOIR = CAS_AUTOFACTURE.find(([n]) => n === "avoir")![1];

function reel(base: AutofactureData, n: number, tva: boolean): AutofactureData {
  return {
    ...base,
    libelleIdentifiantFournisseur: "SIRET",
    regimeHonoraires: tva ? "assujetti_20" : "franchise_293b",
    identite: { ...base.identite, raisonSociale: "Axion-IA SAS", site: "axion-ia.com" },
    sousTraitant: {
      ...base.sousTraitant,
      nom: NOM,
      adresseProfessionnelle: ADRESSE,
      siret: SIRET,
      numeroTvaIntracom: tva ? "FR12123456789" : null,
    },
    lignes: Array.from({ length: n }, (_, i) => ({
      designation: `Commission d'apport, Journée IA (commande ${i + 1})`,
      montantHtCents: 45_000,
    })),
  };
}

interface Mot {
  texte: string;
  x: number;
  y: number;
  largeur: number;
}

async function pages(d: AutofactureData) {
  const element = React.createElement(AutofactureHonorairesPdf, { data: d });
  const pdf = await renderToBuffer(element as unknown as React.ReactElement<DocumentProps>);
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const rendu: Array<{ largeur: number; hauteur: number; mots: Mot[] }> = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const [, , largeur, hauteur] = page.view as [number, number, number, number];
    const { items } = await page.getTextContent();
    const mots = items.flatMap((m) =>
      "str" in m && m.str.trim() !== ""
        ? [{ texte: m.str, x: m.transform[4], y: m.transform[5], largeur: m.width }]
        : [],
    );
    rendu.push({ largeur, hauteur, mots });
  }
  return rendu;
}

const mm = (v: number) => (v * 72) / 25.4;
const aplatir = (m: Mot[]) =>
  m
    .map((i) => i.texte)
    .join(" ")
    .replace(/\s+/g, "");

const CAS = [1, 5, 30].flatMap((n) =>
  [false, true].flatMap((tva) =>
    [
      ["facture", APPORTEUR],
      ["avoir", AVOIR],
    ].map(([nom, base]) => [nom as string, n, tva, base as AutofactureData] as const),
  ),
);

describe("autofacture : l'émetteur en tête", () => {
  it("le nom fait bien 90 caractères", () => expect(NOM).toHaveLength(90));

  it.each(CAS)(
    "%s, %i ligne(s), TVA %s : émetteur en premier, rien hors de la page ni sous les portails",
    async (_nom, n, tva, base) => {
      const p = await pages(reel(base, n, tva));
      const tout = aplatir(p.flatMap((x) => x.mots));
      const nom = NOM.replace(/\s+/g, "");
      expect(tout.indexOf(nom)).toBeGreaterThanOrEqual(0);
      expect(tout.indexOf(nom)).toBeLessThan(tout.search(/axion-ia/i));
      for (const [i, page] of p.entries()) {
        for (const m of page.mots) {
          expect(m.x, m.texte).toBeGreaterThanOrEqual(0);
          expect(m.x + m.largeur, m.texte).toBeLessThanOrEqual(page.largeur);
          expect(m.y, m.texte).toBeGreaterThan(0);
          expect(m.y, m.texte).toBeLessThan(page.hauteur);
        }
        // Bandeau : 47 mm en page 1 (portails à partir de 141 mm), 16 mm ensuite (à partir de 191 mm).
        const bas = page.hauteur - mm(i === 0 ? 47 : 16);
        const bandeau = page.mots.filter((m) => m.y > bas);
        expect(aplatir(bandeau)).toContain(nom);
        for (const m of bandeau) {
          expect(m.x + m.largeur, m.texte).toBeLessThanOrEqual(mm(i === 0 ? 141 : 165));
        }
      }
      const enTete = aplatir(p[0]!.mots.filter((m) => m.y > p[0]!.hauteur - mm(47)));
      expect(enTete).toContain(ADRESSE.replace(/\n/g, ",").replace(/\s+/g, ""));
      expect(enTete).toContain(`SIRET${SIRET}`);
    },
    60_000,
  );
});
