// @vitest-environment node

/**
 * Charte v2 — Manrope 800 est enregistrée en plus, sans toucher `fonts.ts`, et embarquée dans le PDF.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { Document, Font, Page, Text } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { renderPdfToBuffer } from "@/server/qualiopi/documents/render";
import { enregistrerPolicesV2, FICHIER_MANROPE_800, GRAISSE_EXTRA } from "./polices";

function doc(poids: number): React.ReactElement {
  return (
    <Document>
      <Page size="A4">
        <Text style={{ fontFamily: "Manrope", fontWeight: poids, fontSize: 20 }}>
          Titre en Manrope
        </Text>
      </Page>
    </Document>
  );
}

describe("charte v2 — polices", () => {
  it("le fichier Manrope 800 est versionné (sinon l'enregistrement retomberait sur le gras)", () => {
    expect(existsSync(join(process.cwd(), "public", "fonts", FICHIER_MANROPE_800))).toBe(true);
  });

  it("l'enregistrement est idempotent et ne jette pas", () => {
    expect(() => {
      enregistrerPolicesV2();
      enregistrerPolicesV2();
    }).not.toThrow();
    expect(Font.getRegisteredFontFamilies()).toContain("Manrope");
  });

  // ⚠️ Le fichier Manrope-ExtraBold.ttf porte la graisse 800 (OS/2) mais un nom PostScript erroné
  // (« Manrope-ExtraLight ») : on ne cherche donc pas « ExtraBold » dans le PDF, on compare le nom de
  // police embarqué à celui que porte le FICHIER, et à celui de la graisse 700.
  const nomsEmbarques = (buffer: Buffer): string[] =>
    [...buffer.toString("latin1").matchAll(/\/BaseFont \/[A-Z]{6}\+([^\s/]+)/g)].map((m) => m[1]!);
  // Le nom PostScript est stocké en UTF-16 gros-boutiste dans la table `name` du fichier.
  const fichierPorte = (f: string, nom: string): boolean =>
    readFileSync(join(process.cwd(), "public", "fonts", f)).includes(
      Buffer.from(nom, "utf16le").swap16(),
    );

  it("un PDF en graisse 800 embarque la police du fichier Manrope 800, pas la graisse 700", async () => {
    enregistrerPolicesV2();
    const { buffer } = await renderPdfToBuffer(doc(GRAISSE_EXTRA));
    expect(buffer.toString("latin1").startsWith("%PDF")).toBe(true);
    const noms = nomsEmbarques(buffer).filter((n) => n.startsWith("Manrope"));
    expect(noms.length).toBeGreaterThan(0);
    for (const nom of noms) expect(fichierPorte(FICHIER_MANROPE_800, nom)).toBe(true);
    expect(fichierPorte("Manrope-Bold.ttf", noms[0]!)).toBe(false);
  });

  it("le même document en 700 embarque la police du fichier Bold : les pièces actuelles sont inchangées", async () => {
    enregistrerPolicesV2();
    const { buffer } = await renderPdfToBuffer(doc(700));
    const noms = nomsEmbarques(buffer).filter((n) => n.startsWith("Manrope"));
    expect(noms.length).toBeGreaterThan(0);
    for (const nom of noms) expect(fichierPorte("Manrope-Bold.ttf", nom)).toBe(true);
  });

  it("fonts.ts n'enregistre toujours pas la graisse 800 (il reste intact)", () => {
    const src = readFileSync(join(process.cwd(), "src/server/qualiopi/documents/fonts.ts"), "utf8");
    expect(src).not.toContain("ExtraBold");
  });
});
