// @vitest-environment node

/**
 * REFONTE-480 — « Axion-IA.com · raison sociale · Page X / Y » tient sur UNE ligne dans les CGV, les
 * guides et les pièces v2027, raison sociale longue comprise : ni pagination seule, ni tiret parasite.
 */

import React from "react";
import { Document } from "@react-pdf/renderer";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { rendreCgvPdf2027, identiteStatiqueCgv } from "@/server/cgv-pdf-v2027";
import { rendreGuidePdf2027 } from "@/server/guides-reseau/guide-pdf-v2027";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { PageCharte } from "../page-2027";
import { Text } from "../../../charte/v2/texte";

const NOMS = [
  "AXION IA SAS",
  "Atelier Fictif des Tilleuls SAS",
  "Compagnie Imaginaire des Ateliers",
];

const identite = (raisonSociale: string) => ({ ...identiteStatiqueCgv(), raisonSociale });

async function lignesDePagination(buffer: Buffer) {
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
  return { pages: pdf.numPages, toutes: lignes };
}

async function verifier(buffer: Buffer, nom: string) {
  const { pages, toutes } = await lignesDePagination(buffer);
  const lignes = toutes.filter((l) => /Page\s*\d+\s*\//.test(l));
  // L'identité du pied ne finit jamais sur un séparateur suivi d'un tiret ajouté.
  expect(toutes.filter((l) => /·\s*-$|com\s*-$/.test(l.trim()))).toEqual([]);
  const sans = (t: string) => t.replace(/\s+/g, "");
  const attendues = Array.from({ length: pages }, (_, i) =>
    sans(`Axion-IA.com·${nom}·Page${i + 1}/${pages}`),
  );
  // Chaque page porte la pagination entière, d'un seul tenant, sans tiret ajouté.
  for (const attendue of attendues) {
    expect(lignes.some((l) => sans(l).endsWith(attendue))).toBe(true);
  }
}

describe("pied v2027 : la pagination tient sur une ligne", () => {
  it.each(NOMS)(
    "CGV — %s",
    async (nom) => {
      await verifier(await rendreCgvPdf2027(identite(nom)), nom);
    },
    120_000,
  );

  it.each(NOMS)(
    "guide — %s",
    async (nom) => {
      const contenu = {
        code: "gde-essai-01",
        version: 1,
        titre: "Le plan en trois étapes",
        sections: [{ titre: "Pourquoi", paragraphes: ["Un paragraphe."], puces: [] }],
      };
      await verifier(await rendreGuidePdf2027(contenu, identite(nom)), nom);
    },
    60_000,
  );

  it.each(NOMS)(
    "pièce v2027 — %s",
    async (nom) => {
      const { buffer } = await renderPdfToBuffer(
        <Document>
          <PageCharte docTitle="Essai" docNumber="AXI-DOC-2026-001" identite={identite(nom)}>
            <Text>Corps.</Text>
          </PageCharte>
        </Document>,
      );
      await verifier(buffer, nom);
    },
    60_000,
  );
});
