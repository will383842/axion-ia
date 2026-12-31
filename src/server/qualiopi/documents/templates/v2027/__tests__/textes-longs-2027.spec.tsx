// @vitest-environment node

/**
 * REFONTE-480 — textes très longs : un tableau aux cellules hautes et des signatures précédées d'un
 * bloc long. Sur le PDF rendu : rien ne manque, rien ne sort de la page, rien ne se chevauche.
 */

import React from "react";
import { Document } from "@react-pdf/renderer";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { DataTable, DocSection, QualiopiPage, SignatureZone, pdfStyles } from "../cadre-v2";
import { Text } from "../../../charte/v2/texte";

const IDENTITE: OrganismeIdentite = {
  raisonSociale: "Axion-IA SAS",
  nda: "84691234567",
  qualiopi: "",
  siret: "12345678901234",
  adresseSiege: "1 rue de la Paix, 75001 Paris",
  adresseExercice: "1 rue de la Paix, 75001 Paris",
  email: "contact@axion-ia.fr",
  telephone: "",
  site: "https://www.axion-ia.fr",
};

/** Cellule de `n` mots numérotés : chaque mot manquant se voit. */
const mots = (prefixe: string, n: number): string =>
  Array.from({ length: n }, (_, i) => `${prefixe}${i}`).join(" ");

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const colonnes = [
  { key: "a", header: "Élément", flex: 1 },
  { key: "b", header: "Description", flex: 2 },
];

function page(children: React.ReactNode): React.ReactElement {
  return (
    <Document>
      <QualiopiPage docTitle="Essai" docNumber="AXI-DOC-2026-001" identite={IDENTITE}>
        {children}
      </QualiopiPage>
    </Document>
  );
}

const tableau = (titre: string, lignes: number, n: number) => (
  <DocSection title={titre}>
    <DataTable
      columns={colonnes}
      rows={Array.from({ length: lignes }, (_, i) => ({
        a: `ligne${i}`,
        b: mots(`l${i}m`, n),
      }))}
    />
  </DocSection>
);

const attendus = (lignes: number, n: number): string[] =>
  Array.from({ length: lignes }, (_, i) => mots(`l${i}m`, n).split(" ")).flat();

async function examiner(element: React.ReactElement) {
  const { buffer } = await renderPdfToBuffer(element);
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const texte: string[] = [];
  const hors: string[] = [];
  const chevauchements: string[] = [];
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const pg = await pdf.getPage(p);
    const [, , largeur = 0, hauteur = 0] = pg.view;
    const boites: { s: string; x: number; y: number; l: number; h: number }[] = [];
    for (const item of (await pg.getTextContent()).items) {
      if (!("str" in item) || item.str.trim() === "") continue;
      const [, , , , x = 0, y = 0] = item.transform as number[];
      texte.push(item.str);
      if (x < 0 || x + item.width > largeur + 1 || y < 0 || y > hauteur) hors.push(item.str);
      boites.push({ s: item.str, x, y, l: item.width, h: item.height });
    }
    for (let i = 0; i < boites.length; i += 1) {
      for (let j = i + 1; j < boites.length; j += 1) {
        const a = boites[i]!;
        const b = boites[j]!;
        const dx = Math.min(a.x + a.l, b.x + b.l) - Math.max(a.x, b.x);
        const dy = Math.min(a.y + a.h * 0.7, b.y + b.h * 0.7) - Math.max(a.y, b.y);
        if (dx > 2 && dy > 2)
          chevauchements.push(`p${p} ${a.s.slice(0, 30)} / ${b.s.slice(0, 30)}`);
      }
    }
  }
  return { pages: pdf.numPages, texte: texte.join(" "), hors, chevauchements };
}

async function verifier(element: React.ReactElement, motsAttendus: readonly string[]) {
  const r = await examiner(element);
  const lus = new Set(r.texte.split(/\s+/));
  expect(motsAttendus.filter((m) => !lus.has(m))).toEqual([]);
  expect(r.hors).toEqual([]);
  expect(r.chevauchements.slice(0, 5)).toEqual([]);
}

describe("textes très longs : rien ne manque, ne sort de la page ni ne se chevauche", () => {
  it.each([
    ["tableau court (insécable) aux cellules hautes", "Tableau", 6, 200],
    ["une seule cellule plus haute qu'une page ou presque", "Tableau", 2, 300],
    ["annexe (lignes resserrées) aux cellules hautes", "Annexe 1 : détail", 16, 80],
    ["annexe courte aux cellules très hautes", "Annexe 2 : détail", 4, 350],
  ])(
    "%s",
    async (_nom, titre, lignes, n) => {
      await verifier(page(tableau(titre, lignes, n)), attendus(lignes, n));
    },
    60_000,
  );

  it.each([200, 330, 420])(
    "bloc de %i mots puis signatures : le bloc et les cadres restent entiers",
    async (n) => {
      const parties = [
        { titre: "Pour l'organisme", nom: "Alice Dupont" },
        { titre: "Pour le client", nom: mots("nom", 30) },
      ];
      await verifier(
        page(
          <>
            <DocSection title="Objet">
              <Text style={pdfStyles.paragraph}>{mots("avant", 150)}</Text>
            </DocSection>
            <DocSection title="Engagements">
              <Text style={pdfStyles.paragraph}>{mots("bloc", n)}</Text>
            </DocSection>
            <DocSection title="Signatures">
              <SignatureZone parties={parties} />
            </DocSection>
          </>,
        ),
        [
          ...mots("avant", 150).split(" "),
          ...mots("bloc", n).split(" "),
          ...mots("nom", 30).split(" "),
        ],
      );
    },
    60_000,
  );

  // La hauteur des signatures n'est pas comptée par la retenue : cadres signés, empilés, et bloc
  // juste sous le volume retenu.
  it.each([1, 2, 3])(
    "%i signature(s) apposée(s) sous un bloc long",
    async (nb) => {
      const preuve = {
        signataireNom: "Sophie Martin",
        signataireQualite: "Formatrice",
        signeAtLisible: "10/06/2026 17:05",
        empreinte: "a".repeat(64),
        methode: "trace" as const,
        imageSrc: PNG,
      };
      const parties = Array.from({ length: nb }, (_, i) => ({
        titre: `Partie${i}`,
        nom: "Alice Dupont",
        signature: preuve,
      }));
      const bloc = mots("bloc", 260);
      const r = await examiner(
        page(
          <>
            <DocSection title="Engagements">
              <Text style={pdfStyles.paragraph}>{bloc}</Text>
            </DocSection>
            <DocSection title="Signatures">
              <SignatureZone parties={parties} />
            </DocSection>
          </>,
        ),
      );
      const lus = new Set(r.texte.split(/\s+/));
      expect(bloc.split(" ").filter((m) => !lus.has(m))).toEqual([]);
      expect(r.texte.match(/Partie\d/g)).toHaveLength(nb);
      expect(r.texte.replace(/\s+/g, "").split("a".repeat(64))).toHaveLength(nb + 1);
      expect(r.hors).toEqual([]);
      expect(r.chevauchements.slice(0, 5)).toEqual([]);
    },
    60_000,
  );
});
