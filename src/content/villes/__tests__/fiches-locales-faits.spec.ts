// Fiche corr-fiches-locales : plus de « demi-journée » ni de durées en heures dans les fiches locales (R6, R13).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(__dirname, "..", "fiches-locales");
const FICHES = readdirSync(DOSSIER).filter((f) => f.endsWith(".ts"));

// On ignore les URL (jeux de données) : seules les phrases rendues comptent.
function sansUrl(texte: string): string {
  return texte.replace(/https?:\/\/\S+/g, "");
}

const INTERDITS: ReadonlyArray<[string, RegExp]> = [
  ["demi-journée", /demi-journée/i],
  ["2 à 4 h / entre 2 et 4 h", /\b2 (à|et) 4 ?(h|heures)\b/i],
  [
    "formation de 4 h",
    /\b4 ?(h|heures) de formation|formation de 4 ?(h|heures)|formation (qui occupe|qui dure) 4 ?h/i,
  ],
  ["promesse de disponibilité 99 %", /99 ?%/],
  ["sans abonnement", /sans abonnement/i],
];

describe("Fiches locales : déroulé public sans heures", () => {
  it("lit bien des fiches", () => {
    expect(FICHES.length).toBeGreaterThanOrEqual(27);
  });
  for (const f of FICHES) {
    const texte = sansUrl(readFileSync(join(DOSSIER, f), "utf8"));
    for (const [nom, re] of INTERDITS) {
      it(`${f} : aucune formule « ${nom} »`, () => {
        expect(texte).not.toMatch(re);
      });
    }
  }
});
