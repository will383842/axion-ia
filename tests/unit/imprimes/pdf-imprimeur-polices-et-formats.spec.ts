/**
 * PDF « imprimeur » du dépôt : aucune police Type3, dimensions conformes.
 *
 * POURQUOI (2026-12-16) — Vistaprint a refusé le flyer A5 (« Incorporez toutes
 * les polices ») : Chromium/Skia écrit une police variable, ou un gras/italique
 * synthétique, en Type3 sans FontFile. Un imprimeur n'accepte que des polices
 * incorporées (TrueType/CID) ou aucune police (lettres en tracés).
 *
 * `DETTE_TYPE3` liste les fichiers proposés à l'impression qui n'ont PAS encore
 * été corrigés (source hors dépôt). Un fichier de cette liste DOIT encore être
 * en faute : dès qu'il est corrigé, le test rougit et demande de le retirer de
 * la liste — la dette ne peut que diminuer, jamais se périmer en silence.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { contenuPdf } from "@/features/apporteurs-reseau/supports/__tests__/pdf-imprimeur-controles";

const RACINE = process.cwd();
const MM = 72 / 25.4;
/** Chromium quantifie la cote de page (≈ 0,15 mm d'écart constaté) : tolérance 0,5 mm. */
const TOLERANCE_MM = 0.5;
const SANS_QUALIOPI = "docs/pdf-hors-ligne-sans-qualiopi";

interface Imprimeur {
  fichier: string;
  /** Dimensions annoncées de CHAQUE page, en mm (fond perdu compris). */
  dims: [number, number];
  pages: number;
}

const CORRIGES: Imprimeur[] = [
  // A5 148 × 210 + 3 mm de fond perdu (charte § 13.10, src/content/imprimes.ts)
  { fichier: `${SANS_QUALIOPI}/imprimes/flyer-a5-axion-ia.pdf`, dims: [154, 216], pages: 2 },
  {
    fichier: `${SANS_QUALIOPI}/imprimes/depliant-formations-axion-ia.pdf`,
    dims: [210, 297],
    pages: 4,
  },
  {
    fichier: `${SANS_QUALIOPI}/imprimes/depliant-formations-axion-ia-A3.pdf`,
    dims: [420, 297],
    pages: 2,
  },
  // A3 ouvert + 1 mm de fond perdu de chaque côté (gabarit Vistaprint)
  {
    fichier: `${SANS_QUALIOPI}/imprimes/depliant-formations-axion-ia-VISTAPRINT.pdf`,
    dims: [422, 299],
    pages: 2,
  },
  // A3 ouvert + 3 mm de fond perdu de chaque côté (Exaprint)
  {
    fichier: `${SANS_QUALIOPI}/imprimes/depliant-formations-axion-ia-EXAPRINT.pdf`,
    dims: [426, 303],
    pages: 2,
  },
];

/** Encore en Type3 : source hors dépôt, à refabriquer (voir la PR du 2026-12-16). */
const DETTE_TYPE3: string[] = [
  `${SANS_QUALIOPI}/catalogue-formations-ia-axion-ia.pdf`,
  `${SANS_QUALIOPI}/catalogue/catalogue-axion-ia.pdf`,
];

const aDuType3 = (fichier: string) =>
  /\/Subtype\s*\/Type3/.test(contenuPdf(readFileSync(join(RACINE, fichier))));

describe("PDF imprimeur : polices et formats", () => {
  for (const { fichier, dims, pages } of CORRIGES) {
    describe(fichier, () => {
      const b = () => readFileSync(join(RACINE, fichier));

      it("n'a aucune police Type3 ni police standard non incorporée", () => {
        const tout = contenuPdf(b());
        expect(tout).not.toMatch(/\/Subtype\s*\/Type3/);
        expect(tout).not.toMatch(/\/BaseFont\s*\/(?:Helvetica|Times|Courier)/);
      });

      it("toute police restante est TrueType/CID avec son FontFile", () => {
        const tout = contenuPdf(b());
        if (/\/Type\s*\/Font\b/.test(tout)) expect(tout).toMatch(/\/FontFile[23]?\s/);
      });

      it(`a ${pages} pages de ${dims[0]} × ${dims[1]} mm (± ${TOLERANCE_MM} mm)`, () => {
        const boites = [
          ...b()
            .toString("latin1")
            .matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g),
        ];
        expect(boites).toHaveLength(pages);
        for (const m of boites) {
          expect(Math.abs(Number(m[1]) / MM - dims[0])).toBeLessThanOrEqual(TOLERANCE_MM);
          expect(Math.abs(Number(m[2]) / MM - dims[1])).toBeLessThanOrEqual(TOLERANCE_MM);
        }
      });
    });
  }

  describe("dette connue (Type3, source hors dépôt)", () => {
    for (const fichier of DETTE_TYPE3) {
      it(`${fichier} est encore en Type3 (sinon : le retirer de DETTE_TYPE3 et l'ajouter à CORRIGES)`, () => {
        expect(existsSync(join(RACINE, fichier))).toBe(true);
        expect(aDuType3(fichier)).toBe(true);
      });
    }
  });

  it("le fond perdu annoncé du flyer est celui du fichier (3 mm → 154 × 216 mm)", () => {
    const src = readFileSync(join(RACINE, "src/content/imprimes.ts"), "utf8");
    expect(src).toContain("154 × 216 mm avec 3 mm de fond perdu");
    expect(src).not.toContain("151 × 213");
  });
});
