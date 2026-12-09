import { describe, expect, it } from "vitest";
import {
  AU_DELA_EFFECTIF_FR,
  DELAI_AU_DEVIS_FR,
  DELAI_MISE_EN_PLACE_FR,
  DEROULE_PUBLIC_JOURNEE_IA_FR,
  PUBLICS_COURT_FR,
  PUBLICS_LISTE,
  PUBLICS_SITE_FR,
  ZONE_INTERVENTION_FR,
} from "@/content/faits-reference";
import {
  GARANTIE_SOUS_CONDITIONS,
  LIEN_CGV_GARANTIE,
  garantieSitePhrase,
} from "@/content/garantie-site";
import { seuilGarantieEur } from "@/content/journee-ia-commun";
import { OFFRE_JOURNEE_IA } from "@/content/offre";
import { formatAmount } from "@/content/pricing";

describe("faits de référence", () => {
  it("textes exacts", () => {
    expect(PUBLICS_LISTE).toEqual([
      "PME",
      "TPE",
      "ETI",
      "grands groupes",
      "administrations et services de l'État",
    ]);
    expect(PUBLICS_LISTE[0]).toBe("PME");
    expect(PUBLICS_SITE_FR).toBe(
      "les PME d'abord, et aussi les TPE, les ETI, les grands groupes, les administrations et les services de l'État",
    );
    expect(PUBLICS_COURT_FR).toBe(
      "les entreprises et les organisations, de la PME au grand groupe et aux administrations",
    );
    expect(AU_DELA_EFFECTIF_FR).toBe("par site, par service ou par équipe ; au-delà, sur devis");
    expect(ZONE_INTERVENTION_FR).toBe("dans vos locaux, partout en France, outre-mer compris");
    expect(DELAI_MISE_EN_PLACE_FR).toBe(
      "Des délais rapides : de quelques jours pour un projet simple à plusieurs mois pour une intégration complexe. Délai précisé au devis.",
    );
    expect(DELAI_AU_DEVIS_FR).toBe("délai précisé au devis");
    expect(DEROULE_PUBLIC_JOURNEE_IA_FR).toBe(
      "Audit le matin : on découvre avec vous ce qui peut vous faire gagner du temps et de la rentabilité. Formation l'après-midi, pour vos équipes.",
    );
  });

  it("aucune constante ne porte de chiffre de délai", () => {
    for (const t of [
      PUBLICS_SITE_FR,
      PUBLICS_COURT_FR,
      AU_DELA_EFFECTIF_FR,
      ZONE_INTERVENTION_FR,
      DELAI_MISE_EN_PLACE_FR,
      DELAI_AU_DEVIS_FR,
      DEROULE_PUBLIC_JOURNEE_IA_FR,
    ]) {
      expect(t).not.toMatch(/\d+\s*(jours?|semaines?|mois)/);
    }
  });

  it("garantie du site : montant calculé puis 3 fois le prix HT", () => {
    const p = garantieSitePhrase();
    const i = p.indexOf(formatAmount(seuilGarantieEur()));
    expect(i).toBeGreaterThan(-1);
    expect(p.indexOf("soit 3 fois le prix HT de la journée")).toBeGreaterThan(i);
    expect(p.startsWith("Garantie écrite : au moins ")).toBe(true);
    expect(p.endsWith("ou vous êtes remboursé.")).toBe(true);
    expect(GARANTIE_SOUS_CONDITIONS).toBe("Sous conditions");
    expect(LIEN_CGV_GARANTIE.href).toBe("/conditions-generales");
  });

  it("offre : cible et lieu lisent les sources", () => {
    expect(OFFRE_JOURNEE_IA.cible.libelle).toBe("Entreprises et organisations");
    expect(OFFRE_JOURNEE_IA.cible.pourPlusGrand).toBe(AU_DELA_EFFECTIF_FR);
    expect(OFFRE_JOURNEE_IA.deroule.lieu).toBe(ZONE_INTERVENTION_FR);
    expect(OFFRE_JOURNEE_IA.deroule.heuresAuditMin).toBe(2);
    expect(OFFRE_JOURNEE_IA.deroule.heuresAuditMax).toBe(4);
  });
});
