// Page Tarifs : garantie avec sa condition, délai de mise en place sans chiffre, FAQ « Y a-t-il un
// abonnement ? » (plan de corrections du 09/12/2026, fiche corr-tarifs ; faits R3, R4, R8, R13).

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { DELAI_MISE_EN_PLACE_FR, DEROULE_PUBLIC_JOURNEE_IA_FR } from "@/content/faits-reference";
import {
  GARANTIE_SOUS_CONDITIONS,
  LIEN_CGV_GARANTIE,
  garantieSitePhrase,
} from "@/content/garantie-site";
import { seuilGarantieEur } from "@/content/journee-ia-commun";
import { formatAmount } from "@/content/pricing";

const SOURCE = readFileSync(join(process.cwd(), "src/app/[locale]/tarifs/page.tsx"), "utf8");
/** Le code seul : les commentaires de tête parlent de l'ancien état. */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");

describe("Tarifs : la garantie, complète", () => {
  it("la carte Journée IA affiche le montant calculé, « soit 3 fois », la condition, « Sous conditions » et le lien CGV", () => {
    expect(garantieSitePhrase()).toContain(formatAmount(seuilGarantieEur(), "fr"));
    expect(garantieSitePhrase()).toContain("soit 3 fois le prix HT de la journée");
    expect(CODE).toContain("{garantieSitePhrase()} {GARANTIE_PHRASE} {CONDITION_GARANTIE}");
    expect(CODE).toContain("GARANTIE_SOUS_CONDITIONS");
    expect(CODE).toContain("LIEN_CGV_GARANTIE.href");
    expect(GARANTIE_SOUS_CONDITIONS).toBe("Sous conditions");
    expect(LIEN_CGV_GARANTIE.href).toBe("/conditions-generales");
  });

  it("le chapeau FR porte la phrase, la condition et « Sous conditions »", () => {
    expect(CODE).toMatch(
      /\$\{RAPPORT_COMPLET\} \$\{GARANTIE_PHRASE\} \$\{CONDITION_GARANTIE\} \$\{GARANTIE_SOUS_CONDITIONS\}/,
    );
  });

  it("le déroulé public n'a aucune heure", () => {
    expect(CODE).toContain("DEROULE_PUBLIC_JOURNEE_IA_FR");
    expect(DEROULE_PUBLIC_JOURNEE_IA_FR).not.toMatch(/\d/);
    expect(CODE).not.toContain("DEROULE_JOURNEE_IA}");
    expect(CODE).not.toMatch(/2 à 4 h|2 to 4 h/);
  });
});

describe("Tarifs : le délai de mise en place et l'abonnement", () => {
  it("le délai vient de la source unique, sans « semaines »", () => {
    expect(CODE).toContain("${DELAI_MISE_EN_PLACE_FR}");
    expect(DELAI_MISE_EN_PLACE_FR).not.toMatch(/\d+\s*(jours?|semaines?|mois)/);
    expect(CODE).not.toMatch(/semaines|weeks/);
  });

  it("la FAQ « Y a-t-il un abonnement ? » remplace « Aucun engagement annuel »", () => {
    expect(CODE).toMatch(/Y a-t-il un abonnement(\\u202f| )\?/);
    expect(CODE).toContain("se paient une fois");
    expect(CODE).toContain("une mise en service, puis un prix par mois");
    expect(CODE).not.toContain("Aucun engagement annuel");
    expect(CODE).not.toContain("Maintenance optionnelle");
  });

  it("aucun prix ni détail d'abonnement, aucun « sans abonnement »", () => {
    expect(CODE).not.toMatch(/€\s?\/\s?mois|€ par mois|sans abonnement/i);
  });
});
