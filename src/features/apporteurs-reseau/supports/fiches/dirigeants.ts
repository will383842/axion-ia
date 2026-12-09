import { DELAI_AU_DEVIS_FR } from "@/content/faits-reference";

import type { FicheTextes } from "../types";
import { APPEL_DIAGNOSTIC } from "./commun";

/**
 * S08 : les textes de `TEXTES-CLIENTS-CLARTE.md` (titre bénéfice d'abord, offre en sous-titre). Aucun montant :
 * « Sur devis ». « Membre clé de votre équipe » (jamais « collaborateur clé » : côté client, « collaborateur »
 * ne désigne que les collaborateurs Axion-IA.com).
 */
export function ficheDirigeants(): FicheTextes {
  return {
    cle: "dirigeants",
    titreDocument: "Dirigeants : une journée en tête-à-tête · Axion-IA.com",
    carteStyle: "etapes",
    hero: {
      surtitre: "L’accompagnement des dirigeants, Axion-IA.com",
      avant: "Une journée en tête-à-tête pour savoir ",
      accent: "quoi faire de l’IA",
      apres: "",
      chapo: `Un expert d’Axion-IA.com passe la journée avec vous, sur vos vrais sujets. Vous repartez avec vos priorités, puis une note écrite (${DELAI_AU_DEVIS_FR}).`,
      pastilles: [
        "1 journée de 7 à 8 h",
        `note écrite : ${DELAI_AU_DEVIS_FR}`,
        "sur site, à distance ou les deux",
      ],
      arche: "1 j",
    },
    cartes: [
      {
        numero: "1",
        etiquette: "Pour vous",
        titre: "Une journée rien que pour vous, parfois deux",
        texte:
          "Le point sur l’IA dans votre secteur et 5 à 10 actions classées par impact et par urgence, écrites dans votre note.",
      },
      {
        numero: "2",
        etiquette: "Pour un membre clé de votre équipe",
        titre: "Secrétariat, comptabilité, vente",
        texte: `Une journée sur ses vrais dossiers. Ensuite (${DELAI_AU_DEVIS_FR}), il reçoit ses consignes à l’IA prêtes à l’emploi et un plan d’action.`,
      },
      {
        numero: "3",
        etiquette: "Pour vos équipes",
        titre: "Une conférence",
        texte:
          "Une journée devant vos dirigeants ou vos équipes (séminaire, lancement d’année), pour poser les repères sur l’IA.",
      },
    ],
    avant: [],
    apres: [],
    appel: APPEL_DIAGNOSTIC,
    bonus: `Vous obtenez des priorités claires et écrites, que vous pouvez relire et transmettre.\nComment ça se passe : 1. Diagnostic IA gratuit de 45 minutes. 2. Nous préparons la journée sur votre secteur et votre poste. 3. La journée, 7 à 8 h. 4. Votre note écrite (${DELAI_AU_DEVIS_FR}).`,
    mise: {
      gauche: "Sur devis · confidentialité totale",
      droite: "Un seul interlocuteur chez Axion-IA.com",
    },
  };
}
