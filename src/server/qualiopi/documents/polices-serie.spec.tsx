// @vitest-environment node
/**
 * Rendus PDF EN SÉRIE : aucune lettre ne doit se perdre d'une pièce à la suivante (REFONTE-437).
 *
 * Le moteur PDF réunit deux fichiers de police qui portent le même nom interne (PostScript).
 * Quand « italique » et droit partageaient ce nom, une lettre vue d'abord en italique perdait son
 * caractère dans les PDF suivants du même processus. Un rendu isolé ne le voit pas : il en faut deux.
 */
import React from "react";
import { describe, it, expect, beforeAll } from "vitest";
import { Document, Font, Page, Text, renderToBuffer } from "@react-pdf/renderer";
import { extractText, getDocumentProxy } from "unpdf";
import { registerQualiopiPdfFonts } from "./fonts";
import { QUALIOPI_BRAND_FONTS } from "@/server/qualiopi/brand/brand-tokens";

const PHRASE = "Émargement Ordinateur Banque européenne L.6316-3 10 du Code";

async function texteDe(noeud: React.ReactElement<React.ComponentProps<typeof Document>>) {
  const pdf = await getDocumentProxy(new Uint8Array(await renderToBuffer(noeud)));
  const { text } = await extractText(pdf, { mergePages: true });
  return text.replace(/\s+/g, " ").trim();
}

beforeAll(() => registerQualiopiPdfFonts());

describe("deux PDF à la suite : le second se relit lettre pour lettre", () => {
  it.each([
    [QUALIOPI_BRAND_FONTS.sans, 400],
    [QUALIOPI_BRAND_FONTS.sans, 700],
    [QUALIOPI_BRAND_FONTS.mono, 400],
    [QUALIOPI_BRAND_FONTS.mono, 700],
    [QUALIOPI_BRAND_FONTS.serif, 700],
    [QUALIOPI_BRAND_FONTS.serif, 400],
  ] as const)(
    "%s %i",
    async (fontFamily, fontWeight) => {
      const style = { fontFamily, fontWeight };
      const page = { padding: 30, fontSize: 12 };
      // Le premier PDF écrit d'abord un autre mot en droit, puis la phrase en italique : c'est
      // l'italique qui fait découvrir les lettres à la copie droite, embarquée en premier.
      await renderToBuffer(
        <Document>
          <Page size="A4" style={page}>
            <Text style={style}>ment</Text>
            <Text style={{ ...style, fontStyle: "italic" }}>Bon pour accord É O L -6 qxz</Text>
          </Page>
        </Document>,
      );
      const second = (
        <Document>
          <Page size="A4" style={page}>
            <Text style={style}>{PHRASE}</Text>
          </Page>
        </Document>
      );
      expect(await texteDe(second)).toBe(PHRASE);
    },
    40_000,
  );
});

describe("un même fichier de police, d'une demande à l'autre", () => {
  const page = (fontFamily: string, texte: string) => (
    <Document>
      <Page size="A4" style={{ padding: 30, fontSize: 12 }}>
        <Text style={{ fontFamily }}>{texte}</Text>
      </Page>
    </Document>
  );

  it.each(Object.values(QUALIOPI_BRAND_FONTS))(
    "%s : une lettre vue d'abord dans un accent garde son caractère",
    async (famille) => {
      await renderToBuffer(page(famille, "Éàçô"));
      expect(await texteDe(page(famille, "E a c o"))).toBe("E a c o");
    },
    40_000,
  );

  it("un dessin redemandé pour un autre caractère suit ce caractère", async () => {
    const descripteur = { fontFamily: QUALIOPI_BRAND_FONTS.sans, fontWeight: 700 };
    await Font.load(descripteur);
    const police = Font.getFont(descripteur)!.data as unknown as {
      getGlyph(id: number, codePoints?: number[]): { codePoints: number[] };
    };
    const APOSTROPHE = 0x2019;
    const DROITE = 0x27;
    expect(police.getGlyph(219, [APOSTROPHE]).codePoints).toEqual([APOSTROPHE]);
    expect(police.getGlyph(219, [DROITE]).codePoints).toEqual([DROITE]);
    expect(police.getGlyph(219).codePoints).toEqual([DROITE]);
    expect(police.getGlyph(219, [APOSTROPHE]).codePoints).toEqual([APOSTROPHE]);
  });
});

describe("garde : dans chaque famille, un fichier et un nom interne par style chargé", () => {
  it.each(Object.values(QUALIOPI_BRAND_FONTS))("%s", async (famille) => {
    const sources = Font.getRegisteredFonts()[famille]?.sources ?? [];
    expect(sources.length).toBeGreaterThanOrEqual(3);

    const fichiers: string[] = [];
    const noms: string[] = [];
    for (const { src, fontStyle, fontWeight } of sources) {
      const descripteur = { fontFamily: famille, fontStyle, fontWeight };
      await Font.load(descripteur);
      fichiers.push(src);
      noms.push(Font.getFont(descripteur)?.data?.postscriptName ?? "");
    }
    expect(noms).not.toContain("");
    expect(new Set(fichiers).size).toBe(fichiers.length);
    expect(new Set(noms).size).toBe(noms.length);
  });
});
