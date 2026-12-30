// @vitest-environment node
// Un PDF ne dérègle jamais le suivant (voir l'en-tête de `glyphes-justes.ts`). L'ORDRE des essais compte :
// le témoin passe AVANT la correction, qui vaut ensuite pour tout le processus.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Document, Font, Page, Text, renderToBuffer } from "@react-pdf/renderer";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";

import { garantirGlyphesJustes } from "../glyphes-justes";

const PHRASE = "pour un autre client que vous, si toutes les pièces, la date, le nom sont là";
let n = 0;
/** La même police, chargée à neuf : comme un serveur qui vient de démarrer. */
const policeNeuve = (fichier = "Manrope-Regular.ttf"): string => {
  const family = `Essai${n++}`;
  Font.register({ family, src: join(process.cwd(), "public", "fonts", fichier) });
  return family;
};
const rendre = (texte: string, fontFamily: string) =>
  renderToBuffer(
    <Document>
      <Page style={{ fontFamily, fontSize: 10 }}>
        <Text style={{ width: 130 }} hyphenationCallback={(m) => [m]}>
          {texte}
        </Text>
      </Page>
    </Document>,
  );
/** Les lignes telles qu'elles sont coupées. */
async function lignes(pdf: Buffer): Promise<string> {
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(pdf)));
  return text.join("\n");
}
const mots = (t: string) => t.split(/\s+/).filter(Boolean);

describe("un PDF ne dérègle jamais le suivant", () => {
  it("témoin : sans correction, un PDF avec « ; » coupe les mots du suivant", async () => {
    const famille = policeNeuve();
    await rendre("un ; deux", famille);
    expect(mots(await lignes(await rendre(PHRASE, famille)))).not.toEqual(mots(PHRASE));
  }, 60_000);

  it.each([
    "Manrope-Regular.ttf",
    "Manrope-Bold.ttf",
    "Manrope-ExtraBold.ttf",
    "Fraunces-Bold.ttf",
    "Fraunces-Italic.ttf",
    "Inconsolata-Regular.ttf",
  ])(
    "%s : même découpe qu'un rendu seul, à la suite et en même temps",
    async (fichier) => {
      garantirGlyphesJustes();
      const seul = await lignes(await rendre(PHRASE, policeNeuve(fichier)));
      expect(mots(seul)).toEqual(mots(PHRASE));

      const suite = policeNeuve(fichier);
      await rendre("Éà ; : … ”", suite);
      expect(await lignes(await rendre(PHRASE, suite))).toBe(seul);

      const ensemble = policeNeuve(fichier);
      const rendus = await Promise.all(
        ["Éà ; : … ”", PHRASE, "un ; deux", PHRASE, "« … »", PHRASE].map((t) =>
          rendre(t, ensemble),
        ),
      );
      for (const i of [1, 3, 5]) expect(await lignes(rendus[i]!)).toBe(seul);
      expect(await lignes(await rendre(PHRASE, ensemble))).toBe(seul);
    },
    60_000,
  );

  it("une police déréglée AVANT la correction est réparée au rendu suivant", async () => {
    const famille = policeNeuve();
    await Font.load({ fontFamily: famille });
    const police = Font.getFont({ fontFamily: famille })!.data as unknown as {
      _cmapProcessor: { lookup(c: number): number };
      getGlyph(id: number, c?: number[]): { codePoints: number[]; advanceWidth: number };
    };
    const virgule = police._cmapProcessor.lookup(44);
    const nue = police.getGlyph(virgule);
    expect(nue.codePoints).toEqual([]);
    const nommee = police.getGlyph(virgule, [44]);
    expect(nommee.codePoints).toEqual([44]);
    expect(nommee.advanceWidth).toBe(nue.advanceWidth);
    expect(police.getGlyph(virgule, [44])).toBe(nommee);
  });

  it("une police déjà corrigée par `documents/fonts.ts` n'est pas corrigée deux fois", async () => {
    garantirGlyphesJustes();
    const lecture = async (marquee: boolean) => {
      const fontFamily = policeNeuve();
      const source = Font.getFont({ fontFamily }) as unknown as {
        data: object;
        suitSesCaracteres?: boolean;
      };
      if (marquee) source.suitSesCaracteres = true;
      await Font.load({ fontFamily });
      return Object.hasOwn(source.data, "getGlyph");
    };
    expect(await lecture(false)).toBe(true);
    expect(await lecture(true)).toBe(false);
  });

  it("les polices standard (contrats, avenants, CGV) n'ont jamais eu le défaut", async () => {
    for (const f of ["Helvetica", "Helvetica-Bold", "Helvetica-Oblique"]) {
      await Font.load({ fontFamily: f });
      const source = Font.getFont({ fontFamily: f })!;
      expect((source.data as unknown as { type: string }).type).toBe("STANDARD");
      const seul = await lignes(await rendre(PHRASE, f));
      await rendre("Éà ; : …", f);
      expect(await lignes(await rendre(PHRASE, f))).toBe(seul);
    }
  });
});

describe("chaque PDF des apporteurs passe par la correction", () => {
  const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
  const fichiers = execFileSync(
    "git",
    ["ls-files", "src/features/apporteurs-reseau", "src/features/conformite-rgpd"],
    { encoding: "utf8" },
  )
    .split("\n")
    .filter((f) => /\.tsx?$/.test(f) && !/__tests__|\.spec\./.test(f));
  // Un rendu direct du moteur, ou celui des documents Qualiopi.
  const RENDU = /\brenderToBuffer\(|\brenderToStream\(|(?<![\w.])pdf\(|\brenderPdfToBuffer\(/;
  const rendeurs = fichiers.filter((f) => RENDU.test(lire(f)));

  it("les rendeurs attendus sont bien trouvés", () => {
    expect(rendeurs.length).toBeGreaterThanOrEqual(5);
  });
  // Un fichier qui n'emploie que des polices standard n'en a pas besoin : vérifié, pas supposé.
  it.each(rendeurs)("%s", (f) => {
    const source = lire(f);
    const familles = [...source.matchAll(/fontFamily:\s*([^,}\s]+)/g)].map((m) => m[1]!);
    const standard = familles.length > 0 && familles.every((x) => x.startsWith('"Helvetica'));
    if (!standard) expect(source).toMatch(/^\s*garantirGlyphesJustes\(\);$/m);
  });
});
