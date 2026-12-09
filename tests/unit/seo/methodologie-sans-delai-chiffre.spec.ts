// Fiche corr-methodologie (plan de corrections du 09/12/2026) : la page /methodologie, son
// JSON-LD (Article, HowTo, FAQPage) et son habillage n'avancent aucun délai chiffré (R8, R9).
// La « journée » d'intervention (Journée IA) reste permise : c'est l'offre, pas un délai.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const FICHIERS = [
  "src/app/[locale]/methodologie/page.tsx",
  "src/components/sections/MethodologyHeroSchema.tsx",
] as const;

const INTERDITS: ReadonlyArray<readonly [string, RegExp]> = [
  ["audit en 5 jours", /\b(5|cinq|five)[- ](jours|days?)\b/i],
  ["6-8 semaines", /\b6\s*[-–à]\s*8\s*(semaines|sem\.|weeks|wks)/i],
  ["six à huit semaines", /six (à|to) huit|six to eight/i],
  ["sous 30 jours", /\b30[- ](jours|days)\b/i],
  ["délai en semaines", /\b\d+\s*(semaines|weeks?|sem\.|wks)\b/i],
  ["durée ISO du HowTo", /totalTime/],
  ["même équipe", /même équipe du constat/i],
  ["sans abonnement", /sans abonnement|no subscription/i],
];

describe("Méthodologie : aucun délai chiffré (R8, R9)", () => {
  for (const f of FICHIERS) {
    const texte = readFileSync(join(RACINE, f), "utf8");
    for (const [nom, motif] of INTERDITS) {
      it(`${f} ne contient pas « ${nom} »`, () => {
        expect(texte).not.toMatch(motif);
      });
    }
  }

  it("la page importe la formule de délai de la source unique (R9)", () => {
    const page = readFileSync(join(RACINE, FICHIERS[0]), "utf8");
    expect(page).toContain("DELAI_AU_DEVIS_FR");
  });
});
