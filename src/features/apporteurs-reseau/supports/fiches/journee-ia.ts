import {
  CONDITION_GARANTIE,
  DEDUCTION_JOURNEE_IA,
  DELAI_RAPPORT_JOURS_OUVRES,
  GARANTIE_PHRASE,
  RAPPORT_COMPLET,
  remplacerJetons,
} from "@/content/journee-ia-commun";
import { DEROULE_PUBLIC_JOURNEE_IA_FR } from "@/content/faits-reference";
import { EFFECTIF_CIBLE } from "@/content/offre";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

import type { FicheTextes } from "../types";
import { APPEL_DIAGNOSTIC } from "./commun";

/** « Vos gains chiffrés, les tâches à automatiser classées par rentabilité, et votre plan d’action sur 90 jours. » */
function contenuDuRapport(): string {
  const suite = RAPPORT_COMPLET.split(/complet\s*:\s*/)[1] ?? RAPPORT_COMPLET;
  return suite.charAt(0).toLocaleUpperCase("fr-FR") + suite.slice(1);
}

/**
 * S03 : les textes de `TEXTES-CLIENTS-CLARTE.md` (titre bénéfice d'abord). Le seul prix est celui de la
 * Journée IA (`formatTierPrice`) ; garantie, rapport et déduction sont IMPORTÉS de `journee-ia-commun.ts`.
 */
export function ficheJourneeIa(dateFiche: string): FicheTextes {
  const prix = formatTierPrice(JOURNEE_IA_TIER);
  return {
    cle: "journee-ia",
    titreDocument: "La Journée IA · Axion-IA.com",
    carteStyle: "etapes",
    hero: {
      surtitre: "La Journée IA, dans vos locaux, partout en France",
      avant: "En une journée, vous savez où l’IA vous fait ",
      accent: "gagner du temps",
      apres: "",
      chapo: `${DEROULE_PUBLIC_JOURNEE_IA_FR} Pour les entreprises ${EFFECTIF_CIBLE}.`,
      pastilles: [
        `${prix} par journée`,
        "4 h de formation",
        `rapport sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés`,
      ],
      arche: "1 j",
    },
    cartes: [
      {
        numero: "1",
        etiquette: "Le matin",
        titre: "Audit",
        texte:
          "Nous passons vos services en revue avec vous et vos équipes. Nous retenons les 3 à 5 tâches qui rapportent le plus.",
      },
      {
        numero: "2",
        etiquette: "L’après-midi",
        titre: "Formation, 4 h",
        texte:
          "Vos équipes travaillent sur leurs propres dossiers. Chaque participant reçoit une attestation.",
      },
      {
        numero: "3",
        etiquette: "Ensuite",
        titre: `Votre rapport sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés`,
        texte: contenuDuRapport(),
      },
    ],
    avant: [],
    apres: [
      {
        type: "garantie",
        etiquette: "La garantie",
        phrase: `« ${GARANTIE_PHRASE} »`,
        condition: CONDITION_GARANTIE,
      },
    ],
    appel: APPEL_DIAGNOSTIC,
    bonus: remplacerJetons(DEDUCTION_JOURNEE_IA),
    mise: {
      gauche: `${prix} par journée · tarif à jour : axion-ia.com/fr/journee-ia`,
      droite: `Fiche du ${dateFiche}`,
    },
  };
}
