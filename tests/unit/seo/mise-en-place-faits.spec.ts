// Fiche corr-mise-en-place (plan de corrections du 09/12/2026) : la page Mise en place
// n'écrit ni « sans abonnement », ni « c'est à vous », ni « payez une fois », ni délai chiffré.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const FICHIERS = [
  "src/app/[locale]/implementation/page.tsx",
  "src/components/services/implementation/ImplementationFaq.tsx",
  "src/components/services/implementation/ImplementationHero.tsx",
  "src/components/services/implementation/ImplementationMethodology.tsx",
  "src/components/services/implementation/ImplementationWhyChooseUs.tsx",
  "src/content/implementation.ts",
] as const;

const INTERDITS: ReadonlyArray<readonly [string, RegExp]> = [
  ["sans abonnement", /sans abonnement/i],
  ["pas d'abonnement", /pas d['’]abonnement/i],
  ["no subscription", /no (monthly )?subscription/i],
  ["c'est à vous", /c['’]est à vous/i],
  ["it's yours", /it['’]s yours/i],
  ["payez une fois", /pay(ez)? (une fois|once)/i],
  ["délai en semaines", /\d+\s*(à|-|to)\s*\d+\s*(semaines|weeks)/i],
  ["délai en semaines isolé", /\b\d+\s*(semaines|weeks)\b/i],
  ["même équipe", /même équipe du constat/i],
];

describe("Mise en place : faits R8, R10, R13", () => {
  for (const f of FICHIERS) {
    const texte = readFileSync(join(RACINE, f), "utf8");
    for (const [nom, motif] of INTERDITS) {
      it(`${f} ne contient pas « ${nom} »`, () => {
        expect(texte).not.toMatch(motif);
      });
    }
  }

  it("la FAQ importe le délai de la source unique (R8)", () => {
    const faq = readFileSync(join(RACINE, FICHIERS[1]), "utf8");
    expect(faq).toContain("DELAI_MISE_EN_PLACE_FR");
  });

  it("la FAQ propose les deux questions du texte A4 § 4.8", () => {
    const faq = readFileSync(join(RACINE, FICHIERS[1]), "utf8");
    expect(faq).toContain("Et si je veux arrêter ?");
    expect(faq).toContain("Mes données sont-elles en sécurité ?");
  });

  it("le modèle « une mise en service, puis un prix par mois » est écrit", () => {
    const hero = readFileSync(join(RACINE, FICHIERS[2]), "utf8");
    expect(hero).toMatch(/une mise en service, puis un prix par mois/i);
  });
});
