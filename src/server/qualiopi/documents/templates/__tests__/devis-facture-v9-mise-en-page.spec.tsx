// @vitest-environment node

/**
 * REFONTE-490 — mise en page réelle du nouveau dessin, mesurée sur les PDF rendus : pied dans sa
 * réserve, carte des mentions jamais vide, bloc de fin jamais rogné, bandeau borné.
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

import { CHARTE3_MESURES as M, mm } from "../../charte/v3";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { DevisPdf, type DevisData } from "../devis";
import { FacturePdf, type FactureData } from "../facture";
import { CAS_DEVIS_481, CAS_FACTURE_481 } from "./pieces-cas-481.spec-util";

const DEVIS = CAS_DEVIS_481[0]![1];
const FACTURE = CAS_FACTURE_481[0]![1];

interface Morceau {
  str: string;
  x: number;
  y: number;
  largeur: number;
  taille: number;
  page: number;
}

async function morceaux(element: React.ReactElement): Promise<{ items: Morceau[]; pages: number }> {
  const buffer = await renderToBuffer(element as React.ReactElement<DocumentProps>);
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const items: Morceau[] = [];
  for (let p = 1; p <= pdf.numPages; p += 1) {
    for (const item of (await (await pdf.getPage(p)).getTextContent()).items) {
      if ("str" in item && item.str.trim() !== "") {
        const [, , , d, x, y] = item.transform as number[];
        items.push({ str: item.str, x: x!, y: y!, largeur: item.width, taille: d!, page: p });
      }
    }
  }
  return { items, pages: pdf.numPages };
}

const texteDe = (items: Morceau[]) => items.map((i) => i.str).join(" ");
const sansEspaces = (s: string) => s.replace(/\s/g, "");

/** Haut du pied (filet compris) depuis le bas de la page, mesuré sur la ligne du slogan. */
function hautDuPied(items: Morceau[]): number {
  const slogan = items.find((i) => i.str.startsWith(SLOGAN_AXION_COURT.slice(0, 12)));
  expect(slogan, "slogan du pied").toBeDefined();
  return slogan!.y + slogan!.taille * 1.1 + mm(1.5) + 0.85;
}

const ADRESSE_LONGUE =
  "Bâtiment B, escalier 3, Zone d'activités des Trois Vallées, 1245 boulevard de la Liberté-et-des-Droits-de-l'Homme, 42100 Saint-Étienne Cedex 2";
const IDENTITE_PIRE = { ...DEVIS.identite, nda: "", adresseSiege: ADRESSE_LONGUE };

describe("pied de page", () => {
  it.each([
    ["devis", <DevisPdf key="d" data={{ ...DEVIS, identite: IDENTITE_PIRE }} />],
    ["facture", <FacturePdf key="f" data={{ ...FACTURE, identite: IDENTITE_PIRE }} />],
  ])(
    "%s, pire cas (sans numéro d'activité, adresse longue) : pied ≤ réserve",
    async (_n, el) => {
      const { items } = await morceaux(el);
      expect(hautDuPied(items)).toBeLessThanOrEqual(M.basReserve);
    },
    60_000,
  );
});

describe("carte des conditions de règlement", () => {
  const TITRE = "Conditions de règlement et mentions légales";
  const particulier: FactureData = {
    ...FACTURE,
    client: { raisonSociale: "Jeanne Exemple", estPersonnePhysique: true },
  };
  const avoir: FactureData = {
    ...particulier,
    estAvoir: true,
    avoirSurNumero: "AXI-FACT-2026-014",
  };
  const titre = async (data: FactureData) =>
    sansEspaces(texteDe((await morceaux(<FacturePdf data={data} />)).items)).includes(
      sansEspaces(TITRE),
    );

  it("particulier, régime assujetti : pas de carte (facture et avoir)", async () => {
    expect(await titre(particulier)).toBe(false);
    expect(await titre(avoir)).toBe(false);
  }, 60_000);

  it("particulier en franchise : la carte porte la mention de TVA", async () => {
    const data: FactureData = { ...particulier, regimeTva: "franchise_293b" };
    expect(await titre(data)).toBe(true);
    const texte = texteDe((await morceaux(<FacturePdf data={data} />)).items);
    expect(texte).toContain("293 B");
    expect(texte).not.toContain("escompte");
  }, 60_000);

  it("entreprise : les trois mentions (facture et avoir)", async () => {
    for (const data of [FACTURE, { ...FACTURE, estAvoir: true }]) {
      expect(await titre(data)).toBe(true);
      const texte = texteDe((await morceaux(<FacturePdf data={data} />)).items);
      for (const mot of ["pénalités", "indemnité", "escompte"]) expect(texte).toContain(mot);
    }
  }, 60_000);

  it("particulier avec coordonnées bancaires : la carte du RIB reste", async () => {
    const data: FactureData = {
      ...particulier,
      rib: { iban: "FR76 3000 6000 0112 3456 7890 189", bic: "AGRIFRPP", titulaire: "Axion-IA" },
    };
    expect(texteDe((await morceaux(<FacturePdf data={data} />)).items)).toContain("AGRIFRPP");
    expect(await titre(data)).toBe(false);
  }, 60_000);
});

/** Désignation de 500 caractères répartie sur `n` lignes, chaque mot étant unique. */
function designation(prefixe: string, n: number): string {
  const parLigne = Math.floor(500 / n);
  let k = 0;
  return Array.from({ length: n }, () => {
    let ligne = "";
    while (ligne.length < parLigne - 8) ligne += `${prefixe}${(k += 1)} `;
    return ligne.trim();
  }).join("\n");
}

describe("bloc de fin : désignations de 500 caractères avec retours à la ligne", () => {
  const lignes = (n: number) =>
    [1, 2].map((i) => ({
      designation: designation(`m${i}x`, n),
      quantite: 1,
      prixUnitaireHtCents: 100000,
    }));
  const rib = {
    iban: "FR76 3000 6000 0112 3456 7890 189",
    bic: "AGRIFRPP",
    titulaire: "Axion-IA SAS",
    banque: "Banque Exemple",
  };

  // 15 à 20 lignes (la demande), et 25 : au-delà de ce qui tient à deux sur une page.
  for (const n of [15, 18, 20, 25]) {
    const cas: ReadonlyArray<readonly [string, React.ReactElement]> = [
      ["devis", <DevisPdf key="d" data={{ ...DEVIS, lignes: lignes(n) } as DevisData} />],
      [
        "facture",
        <FacturePdf
          key="f"
          data={{
            ...FACTURE,
            lignes: lignes(n),
            rib,
            subrogationOpco: { nomOpco: "OPCO Exemple", numeroDossier: "D-1" },
          }}
        />,
      ],
    ];
    for (const [nom, element] of cas) {
      it(`${nom}, ${n} lignes : tous les mots, rien hors page ni sur le pied`, async () => {
        const { items } = await morceaux(element);
        const texte = sansEspaces(texteDe(items));
        for (const l of lignes(n)) {
          for (const mot of l.designation.split(/\s+/)) expect(texte).toContain(mot);
        }
        expect(texte).toContain("TotalTTC");
        for (const i of items) {
          expect(i.y, i.str).toBeGreaterThanOrEqual(M.piedBas);
          expect(i.y + i.taille, i.str).toBeLessThanOrEqual(mm(297));
        }
        // Le corps (les désignations) reste au-dessus du pied.
        for (const i of items.filter((m) => /m[12]x\d/.test(m.str))) {
          expect(i.y, i.str).toBeGreaterThanOrEqual(M.basReserve - 1);
        }
      }, 60_000);
    }
  }
});

describe("bandeau et colonnes", () => {
  const nomLong = "Fédération interdépartementale des coopératives agricoles et artisanales "
    .repeat(4)
    .slice(0, 250);

  it.each([
    ["minuscules", nomLong],
    ["majuscules", nomLong.toUpperCase()],
  ])(
    "nom de 250 caractères (%s) : sous-titre sur deux lignes, dans le bandeau",
    async (_c, nom) => {
      for (const element of [
        <DevisPdf key="d" data={{ ...DEVIS, client: { ...DEVIS.client, raisonSociale: nom } }} />,
        <FacturePdf
          key="f"
          data={{ ...FACTURE, client: { ...FACTURE.client, raisonSociale: nom } }}
        />,
      ]) {
        const { items } = await morceaux(element);
        const haut = items.filter(
          (i) => i.page === 1 && i.y > mm(297) - M.bandeau && Math.abs(i.taille - 9) < 0.01,
        );
        const lignesY = new Set(haut.map((i) => Math.round(i.y)));
        expect(lignesY.size).toBeGreaterThan(0);
        expect(lignesY.size).toBeLessThanOrEqual(2);
        // Le numéro reste lisible et le nom entier est repris plus bas.
        expect(sansEspaces(texteDe(haut))).toContain("N°AXI-");
        expect(sansEspaces(texteDe(items))).toContain(sansEspaces(nom.slice(-30)));
      }
    },
    60_000,
  );

  it.each([
    ["123456789", "1 234 567,89 €"],
    ["-14500000", "-145 000,00 €"],
  ])(
    "Total HT de %s centimes : sur une seule ligne",
    async (cents, attendu) => {
      const lignes = [
        { designation: "Programme", quantite: 1, prixUnitaireHtCents: Number(cents) },
      ];
      for (const element of [
        <DevisPdf key="d" data={{ ...DEVIS, lignes }} />,
        <FacturePdf key="f" data={{ ...FACTURE, lignes }} />,
      ]) {
        const { items } = await morceaux(element);
        // La cellule « Total HT » de la ligne : sur la ligne de « Programme », à droite.
        const ligne = items.find((i) => i.str.startsWith("Programme"))!;
        const memeLigne = items
          .filter((i) => Math.abs(i.y - ligne.y) < 1 && i.x > mm(150))
          .map((i) => i.str)
          .join("");
        expect(sansEspaces(memeLigne)).toContain(sansEspaces(attendu));
        for (const i of items) expect(i.x + i.largeur, i.str).toBeLessThanOrEqual(mm(210 - 16) + 1);
        // Un montant trop large ne se coupe pas : il mange l'écart avec sa voisine. Au moins 8 pt.
        const cellules = items
          .filter((i) => Math.abs(i.y - ligne.y) < 1 && i.page === ligne.page)
          .sort((g, d) => g.x - d.x);
        const total = cellules.at(-1)!;
        const voisine = cellules.at(-2)!;
        expect(total.x - (voisine.x + voisine.largeur)).toBeGreaterThanOrEqual(8);
      }
    },
    60_000,
  );
});

describe("devis à formules", () => {
  it("deux pages : les formules commencent sur la première, sous leur titre", async () => {
    const formules = CAS_DEVIS_481.find(([n]) => n === "formules")![1];
    const { items, pages } = await morceaux(<DevisPdf data={formules} />);
    expect(pages).toBe(2);
    expect(items.find((i) => i.str.startsWith("Ce qui est compris"))?.page).toBe(1);
  }, 60_000);
});

describe("référence de virement", () => {
  it("le guillemet ouvrant n'est jamais seul en fin de ligne", async () => {
    for (const fin of ["", "-ABCD", "-ABCDEFGH", "-ABCDEFGHIJKL"]) {
      const data: FactureData = {
        ...FACTURE,
        numero: `AXI-FACT-2026-014${fin}`,
        rib: { iban: "FR76 3000 6000 0112 3456 7890 189", bic: "AGRIFRPP", titulaire: "Axion-IA" },
      };
      const { items } = await morceaux(<FacturePdf data={data} />);
      const fins = new Map<string, Morceau>();
      for (const i of items) {
        const cle = `${i.page}:${Math.round(i.y)}`;
        const autre = fins.get(cle);
        if (!autre || i.x > autre.x) fins.set(cle, i);
      }
      for (const i of fins.values()) expect(i.str.trimEnd().endsWith("«"), i.str).toBe(false);
    }
  }, 60_000);
});
