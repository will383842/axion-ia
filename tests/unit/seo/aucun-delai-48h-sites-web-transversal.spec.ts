/**
 * REFONTE-504 : aucun délai chiffré promis dans les textes publics (guide de conviction v2).
 * « sous 48 h » et « délai garanti » ne reviennent ni dans `sites-web.ts` ni dans `transversal.ts`.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const FICHIERS = ["src/content/sites-web.ts", "src/content/transversal.ts"] as const;

const MOTIFS: ReadonlyArray<readonly [string, RegExp]> = [
  ["« sous 48 h » (FR et EN)", /sous\s*48\s*h|within\s*48\s*(?:business\s*)?h|24-48\s*h/i],
  [
    "« délai garanti » ou « délai ferme » (FR et EN)",
    /d[ée]lais?\s+(?:garantis?|fermes?)|guaranteed timeline|firm scope and timeline/i,
  ],
  // Cartes chiffrées : « 6-8 sem », « ≈ wks », « J+3 ».
  [
    "délai en semaines ou en « J+ » dans une carte chiffrée",
    /(?:figure|number): "(?:[^"]*\b(?:sem\b|semaines?|wks?\b|weeks?)|J\+|D\+)/i,
  ],
];

describe("REFONTE-504 : ni « sous 48 h » ni « délai garanti »", () => {
  for (const fichier of FICHIERS) {
    const texte = readFileSync(path.join(process.cwd(), fichier), "utf8").replace(
      /[\u00a0\u202f]/g,
      " ",
    );
    it(`${fichier} est lu (garde anti-vide)`, () => {
      expect(texte.length).toBeGreaterThan(10_000);
    });
    for (const [nom, motif] of MOTIFS) {
      it(`${fichier} : aucun ${nom}`, () => {
        expect(texte.split("\n").filter((ligne) => motif.test(ligne))).toEqual([]);
      });
    }
  }
});
