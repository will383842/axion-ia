// @vitest-environment node
/**
 * F149 — situations types dans le point d'entrée unique du guide : deux interrupteurs
 * (`CONTENU_GUIDE_CONVICTION_V1` et `CONTENU_SITUATIONS_V1`).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildPh3PromptAugmentation, type Ph3AugmentationInput } from "../prompt-augmentation";
import { MARQUEUR_SITUATIONS } from "../../realisations-concretes/selection";
import { MATRICE } from "../source-centrale";
import { blocFichesGuide } from "../generators/branchement-guide";

const BASE: Ph3AugmentationInput = {
  contentType: "pain_point_solution",
  targetSearchIntent: "commercial_investigation",
  targetSecteur: "btp_immobilier",
};
const AVEC_CHAMPS: Ph3AugmentationInput = {
  ...BASE,
  jobId: "job-1",
  targetAudienceSize: "PME",
  targetAudienceOrganisation: "entreprise_privee",
  primaryKeyword: "devis chantier",
  secondaryKeywords: ["bâtiment"],
};

const CLES = [
  "QUALITY_PROFILES_ENABLED",
  "CONTENU_GUIDE_CONVICTION_V1",
  "CONTENU_SITUATIONS_V1",
] as const;
const sauve = Object.fromEntries(CLES.map((k) => [k, process.env[k]]));
beforeEach(() => {
  for (const k of CLES) delete process.env[k];
  process.env.QUALITY_PROFILES_ENABLED = "true";
});
afterEach(() => {
  for (const k of CLES) {
    if (sauve[k] === undefined) delete process.env[k];
    else process.env[k] = sauve[k];
  }
});

const compte = (t: string) => t.split(MARQUEUR_SITUATIONS).length - 1;

describe("situations types (F149)", () => {
  it("interrupteur éteint : sortie identique à l'appel sans les nouveaux champs", () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    expect(buildPh3PromptAugmentation(AVEC_CHAMPS)).toBe(buildPh3PromptAugmentation(BASE));
    process.env.CONTENU_SITUATIONS_V1 = "false";
    expect(buildPh3PromptAugmentation(AVEC_CHAMPS)).toBe(buildPh3PromptAugmentation(BASE));
  });
  it("sans le guide, rien même si les situations sont allumées", () => {
    process.env.CONTENU_SITUATIONS_V1 = "true";
    expect(buildPh3PromptAugmentation(AVEC_CHAMPS)).not.toContain(MARQUEUR_SITUATIONS);
  });
  it("deux interrupteurs allumés : marqueur présent exactement une fois", () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    process.env.CONTENU_SITUATIONS_V1 = "true";
    expect(compte(buildPh3PromptAugmentation(AVEC_CHAMPS))).toBe(1);
  });
  it.each(["blog_from_rss", "barometer_insight", "landing_ville"] as const)(
    "%s : absent",
    (contentType) => {
      process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
      process.env.CONTENU_SITUATIONS_V1 = "true";
      expect(buildPh3PromptAugmentation({ ...AVEC_CHAMPS, contentType })).not.toContain(
        MARQUEUR_SITUATIONS,
      );
    },
  );
  it("la MATRICE ne donne pas de situations à blog_from_rss, barometer_insight, landing_ville", () => {
    for (const t of ["blog_from_rss", "barometer_insight", "landing_ville"] as const)
      expect(MATRICE[t].situations).toBe(false);
  });
  it("profils de qualité éteints, situations allumées : blocFichesGuide porte le bloc", () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    process.env.CONTENU_SITUATIONS_V1 = "true";
    process.env.QUALITY_PROFILES_ENABLED = "false";
    expect(compte(blocFichesGuide(AVEC_CHAMPS))).toBe(1);
    expect(compte(buildPh3PromptAugmentation(AVEC_CHAMPS))).toBe(1);
    // Le type sans situations n'en reçoit pas, même profils éteints.
    expect(compte(blocFichesGuide({ ...AVEC_CHAMPS, contentType: "blog_from_rss" }))).toBe(0);
  });
});
