import { prixJourneeTtcEur } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatAmount, formatTierPrice } from "@/content/pricing";

import type { FicheTextes } from "../types";
import { APPEL_DIAGNOSTIC } from "./commun";

const SUR_DEVIS = "Sur devis";

/**
 * S02 : les textes de `TEXTES-CLIENTS-CLARTE.md` (titre bénéfice d'abord, une définition simple par offre).
 * Seule la Journée IA porte un montant : `formatTierPrice(JOURNEE_IA_TIER)` (HT) et son TTC calculé. Aucune règle de
 * remboursement ici : un renvoi simple à la fiche « La Journée IA », qui seule la porte.
 */
export function ficheServices(): FicheTextes {
  return {
    cle: "services",
    titreDocument: "Tous nos services en une page · Axion-IA.com",
    carteStyle: "tuiles",
    hero: {
      avant: "L’IA qui fait ",
      accent: "gagner du temps",
      apres: " à vos équipes",
      chapo:
        "Axion-IA.com repère où l’IA vous rapporte, forme vos équipes et installe les outils. Partout en France, quelle que soit la taille de votre entreprise.",
      pastilles: ["Un seul interlocuteur", "Toute la France", "Sur vos vrais dossiers"],
      arche: "IA",
    },
    avant: [
      {
        type: "vedette",
        titre: "La Journée IA, ",
        accent: "pour commencer",
        texte:
          "Le matin, nous repérons où l’IA vous fait gagner du temps. L’après-midi, nous formons vos équipes. Tout le détail : fiche « La Journée IA ».",
        prix: formatTierPrice(JOURNEE_IA_TIER),
        prixSous: `par journée · ${formatAmount(prixJourneeTtcEur(), "fr", { compact: true })} TTC`,
      },
    ],
    cartes: [
      {
        numero: "1",
        etiquette: "Audit",
        titre: "Savoir où l’IA vous rapporte",
        texte:
          "Nous repérons les tâches que l’IA peut faire à votre place, avec le gain en heures et en euros.",
        pastille: SUR_DEVIS,
      },
      {
        numero: "2",
        etiquette: "Formation",
        titre: "Des équipes qui s’en servent vraiment",
        texte: "Sur vos propres dossiers, de 4 h à 2 jours, par groupe de 2 à 15 personnes.",
        pastille: SUR_DEVIS,
      },
      {
        numero: "3",
        etiquette: "Mise en place",
        titre: "Les tâches répétitives, faites par l’IA",
        texte: "Nous installons l’outil, relié à vos logiciels, et l’essayons d’abord sur un cas.",
        pastille: SUR_DEVIS,
      },
      {
        numero: "4",
        etiquette: "Dirigeants",
        titre: "Une journée rien que pour vous",
        texte:
          "En tête-à-tête avec un expert, puis une note écrite sous 7 jours. Conférences pour vos équipes.",
        pastille: SUR_DEVIS,
      },
    ],
    apres: [],
    appel: APPEL_DIAGNOSTIC,
  };
}
