import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

import type { FicheTextes } from "../types";

/** S03 : les textes de la maquette validée par Will. Le seul montant vient de `formatTierPrice`. */
export function ficheJourneeIa(dateFiche: string): FicheTextes {
  const prix = formatTierPrice(JOURNEE_IA_TIER);
  const prixCourt = formatTierPrice(JOURNEE_IA_TIER, "fr", { compact: true });
  return {
    cle: "journee-ia",
    titreDocument: "La Journée IA · Axion-IA.com",
    carteStyle: "etapes",
    hero: {
      avant: "La ",
      accent: "Journée IA",
      apres: ", dans vos locaux",
      chapo: "Un audit le matin, la formation de vos équipes l’après-midi. Partout en France.",
      pastilles: [prix, "Par journée", "Rapport complet"],
      arche: "1 j",
    },
    cartes: [
      { numero: "1", titre: "Le matin", texte: "Audit de vos tâches, avec vos équipes." },
      {
        numero: "2",
        titre: "L’après-midi",
        texte: "Formation de vos équipes, 4 h, sur vos vrais cas.",
      },
      { numero: "3", titre: "Ensuite", texte: "Votre rapport complet sous 10 jours ouvrés." },
    ],
    avant: [],
    apres: [
      {
        type: "garantie",
        etiquette: "La garantie",
        phrase: `« ${GARANTIE_PHRASE} »`,
        condition: CONDITION_GARANTIE,
      },
      {
        type: "mise-en-avant",
        grand: prixCourt,
        sous: "HT par journée",
        titre: "Un prix, ",
        accent: "une journée",
        texte: "Le seul tarif public d’Axion-IA.com. Tout le reste se fait sur devis.",
      },
    ],
    mise: {
      gauche: "Tarif à jour : axion-ia.com/fr/journee-ia",
      droite: `Fiche du ${dateFiche}`,
    },
  };
}
