// Fiche corr-mise-en-place-sous-pages (plan de corrections du 09/12/2026) :
// sous-pages Mise en place et automatisations : aucun délai chiffré (R8), aucune formule
// contraire au modèle « une mise en service, puis un prix par mois » (R13), publics (R10).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const FICHIERS = [
  "src/app/[locale]/implementation/par-techno/page.tsx",
  "src/app/[locale]/implementation/par-fonction/[slug]/page.tsx",
  "src/app/[locale]/implementation/par-fonction/page.tsx",
  "src/content/implementation-fr-overrides.ts",
  "src/content/automatisations.ts",
] as const;

const INTERDITS: ReadonlyArray<readonly [string, RegExp]> = [
  ["sans abonnement", /sans abonnement/i],
  ["abonnement par utilisateur", /abonnement par utilisateur/i],
  ["no subscription", /no (monthly |per-seat )?subscription/i],
  ["pas de maintenance imposée", /pas de maintenance mensuelle/i],
  ["c'est à vous", /c['’]est à vous/i],
  ["it's yours", /it['’]s yours/i],
  ["vous payez une fois", /vous payez une fois|you pay once/i],
  ["propriétaire de tout", /propriétaire de tout|you own everything/i],
  ["forfait fixe", /forfait fixe|fixed[- ]fee|fixed price/i],
  ["délai en semaines (plage)", /\d+\s*(à|-|et|to)\s*\d+\s*(semaines|weeks)/i],
  ["délai en semaines", /\b\d+\s*(semaines|weeks?)\b/i],
  ["délai « résultats en semaines »", /résultats en semaines/i],
  ["PME → grands groupes", /PME → grands groupes/],
];

describe("Mise en place (sous-pages) : faits R8, R10, R13", () => {
  for (const f of FICHIERS) {
    const texte = readFileSync(join(RACINE, f), "utf8");
    for (const [nom, motif] of INTERDITS) {
      it(`${f} ne contient pas « ${nom} »`, () => {
        expect(texte).not.toMatch(motif);
      });
    }
  }

  it("le modèle « une mise en service, puis un prix par mois » est écrit dans le catalogue", () => {
    const texte = readFileSync(join(RACINE, FICHIERS[4]), "utf8");
    expect(texte).toMatch(/une mise en service, puis un prix par mois/);
  });
});
