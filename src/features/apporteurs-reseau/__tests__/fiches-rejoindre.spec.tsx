// Les fiches « Rejoindre le réseau » (UN PDF de 3 pages) — textes et rendu (2026-12-08).

import { describe, expect, it, vi } from "vitest";

import { JOURNEE_IA_TIER } from "@/content/pricing";
import { GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { SEUIL_VIGILANCE_CENTS } from "@/lib/vigilance";

import { formulesInterdites } from "../challenge-textes-interdits";
import {
  BOUTON_FICHE,
  FICHE_COMMENT_CA_SE_PASSE,
  FICHE_DEVENIR_APPORTEUR,
  NOM_FICHIER_REJOINDRE,
  PHRASE_PDF_SANS_LIEN,
  texteIntegral,
} from "../fiches-rejoindre-textes";
import { PARRAINAGE_BPS, PARRAINAGE_MOIS, PROTECTION_MOIS, euros } from "../regles";
import { FORFAIT_JOURNEE_IA_CENTS } from "../regles";
import { RESERVATION_PROVISOIRE_JOURS } from "../regle-attribution";
import { rendreFichesRejoindrePdf } from "../fiches-rejoindre-pdf";

const T = texteIntegral();

describe("textes des fiches", () => {
  it("nom du fichier et libellé du bouton", () => {
    expect(NOM_FICHIER_REJOINDRE).toBe("Axion-IA.com-Rejoindre-le-reseau.pdf");
    expect(BOUTON_FICHE).toBe("Je souhaite devenir apporteur d'affaires – recevoir mon contrat");
    expect(PHRASE_PDF_SANS_LIEN).toBe(
      "Cliquez sur le bouton de notre e-mail, ou répondez-y simplement.",
    );
  });

  it("contrat 2.13 allumé : le 10 du mois suivant ; éteint : le délai d'avant", () => {
    expect(T).toContain("jours après");
    expect(T).not.toContain("le 10 du mois suivant");
    vi.stubEnv("APPORTEURS_CONTRAT_2_11", "true");
    vi.stubEnv("APPORTEURS_CONTRAT_2_13", "true");
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    try {
      const allume = texteIntegral();
      expect(allume.match(/le 10 du mois suivant/g)).toHaveLength(2);
      expect(allume).not.toContain("30 jours après");
      expect(allume).not.toContain("jours ouvrés. Ce délai");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("titres exacts des deux fiches", () => {
    expect(FICHE_DEVENIR_APPORTEUR.titre).toBe("Devenir apporteur d'affaires Axion-IA.com");
    expect(T).toContain("Vous connaissez des dirigeants.");
    expect(T).toContain("De votre recommandation");
    expect(T).toContain("à votre virement");
    expect(FICHE_COMMENT_CA_SE_PASSE.etapes).toHaveLength(7);
  });

  it("aucune formule interdite, ni « ! », ni « Grenoble », ni « Aucun gain garanti »", () => {
    expect(formulesInterdites(T)).toEqual([]);
    expect(T).not.toContain("!");
    expect(T).not.toContain("Grenoble");
    expect(T).not.toContain("Aucun gain garanti");
    expect(T).toContain("Axion-IA.com");
    expect(T).not.toMatch(/Axion IA\b|Axion-IA(?!\.com)/);
  });

  it("aucune référence [S…], aucune consigne [visuel : …], ni bloc « À CONFIRMER »", () => {
    expect(T).not.toMatch(/\[S\d+\]/);
    expect(T).not.toMatch(/\[visuel/i);
    expect(T).not.toMatch(/À CONFIRMER/i);
  });

  it("ne cite ni les cartes de visite ni la page web de l'apporteur", () => {
    expect(T.toLowerCase()).not.toContain("carte de visite");
    expect(T).not.toContain("Votre page sur Axion-IA.com");
    expect(T).not.toContain("Ma page");
  });

  it("les montants et délais viennent des constantes", () => {
    const prix = `${euros((JOURNEE_IA_TIER.priceFlat ?? 0) * 100)} HT`;
    expect(T).toContain(prix);
    expect(T).toContain(`${euros(FORFAIT_JOURNEE_IA_CENTS)} HT par Journée IA payée`);
    expect(T).toContain(GARANTIE_PHRASE);
    expect(T).toContain("Un rapport écrit");
    expect(T).not.toMatch(/rapport[^.]{0,60}jours ouvrés/i);
    expect(T).toContain(`réservée ${RESERVATION_PROVISOIRE_JOURS} jours`);
    expect(T).toContain(`pendant ${PROTECTION_MOIS} mois`);
    expect(T).toContain(
      `${PARRAINAGE_BPS / 100} % des commissions nées des commandes signées dans les ${PARRAINAGE_MOIS} mois`,
    );
    expect(T).toContain(euros(SEUIL_VIGILANCE_CENTS));
  });

  it("le bouton du PDF ne porte aucun lien personnel", () => {
    expect(T).toContain(PHRASE_PDF_SANS_LIEN);
    expect(T).not.toMatch(/https?:\/\/[^\s]*(demande-contrat|dossier)/);
  });
});

describe("PDF", () => {
  it("un vrai PDF de 3 pages, léger", async () => {
    const octets = await rendreFichesRejoindrePdf();
    expect(octets.subarray(0, 4).toString()).toBe("%PDF");
    expect(octets.length).toBeLessThan(1_048_576);
    const pages = (octets.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(pages).toBe(3);
  }, 60_000);
});
