// Fiche corr-sites-web : pages Sites web sans « sans abonnement » ni « même équipe » (R13, R14, R8).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "..", "..", "..");
const FICHIERS = [
  "src/components/services/sites-web/SitesWebContactBand.tsx",
  "src/components/services/sites-web/SitesWebFaq.tsx",
  "src/components/services/sites-web/SitesWebMethodology.tsx",
  "src/components/services/sites-web/SitesWebWhy.tsx",
  "src/components/services/sites-web/SitesWebWhyChooseUs.tsx",
  "src/components/services/sites-web/SitesWebWhyNow.tsx",
  "src/components/services/sites-web/SitesWebVisualShowcase.tsx",
  "src/content/sites-web.ts",
];

const INTERDITS: ReadonlyArray<[string, RegExp]> = [
  ["aucun abonnement imposé", /aucun abonnement/i],
  ["no imposed subscription", /no imposed (monthly )?subscription/i],
  ["sans abonnement", /sans abonnement/i],
  ["propriété totale", /propriété totale|full ownership, no imposed/i],
  ["si vous nous quittez", /si vous nous quittez|if you leave us/i],
  ["continue de fonctionner sans nous", /continue de fonctionner|keeps running/i],
  ["même équipe", /même équipe|une seule équipe|same team|one single team/i],
  [
    "délais chiffrés en semaines (FAQ)",
    /2 à 3 semaines|6 à 12 semaines|2 to 3 weeks|6 to 12 weeks/i,
  ],
];

describe("Sites web : modèle économique et fonctionnement interne", () => {
  for (const f of FICHIERS) {
    const texte = readFileSync(join(RACINE, f), "utf8");
    for (const [nom, re] of INTERDITS) {
      it(`${f} : aucune formule « ${nom} »`, () => {
        expect(texte).not.toMatch(re);
      });
    }
  }
  it("la FAQ délais lit la source unique", () => {
    const faq = readFileSync(join(RACINE, FICHIERS[1]!), "utf8");
    expect(faq).toContain("DELAI_MISE_EN_PLACE_FR");
  });
});
