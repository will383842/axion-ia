import { DUREE_RDV } from "@/content/offre";

import type { FicheTextes } from "../types";

/**
 * S08 : les textes de la maquette validée par Will (`S08-dirigeants`), mot pour mot. Aucun montant : « Sur devis ».
 * Ce que `FicheTextes` n'exprime pas (titres de blocs, déroulé, pastilles du bas) est dans `MAQUETTE_DIRIGEANTS`,
 * lu par la page sur mesure `rendu/s08-dirigeants.tsx`.
 */
export const MAQUETTE_DIRIGEANTS = {
  titreTuiles: { avant: "Quatre façons de ", accent: "commencer" },
  titreDeroule: { avant: "Le déroulé, ", accent: "simple" },
  /** Les quatre étapes de la frise ; la deuxième porte l'appel au Diagnostic IA gratuit. */
  etapes: [
    "Préparation sur votre poste",
    "Diagnostic IA gratuit de 45 min",
    "Journée de 7 à 8 h",
    "Livrable écrit sous 7 jours",
  ],
  pastilles: [
    "Sur site, à distance ou mixte",
    "Un seul interlocuteur",
    "Vos dossiers restent chez vous",
  ],
} as const;

export function ficheDirigeants(): FicheTextes {
  return {
    cle: "dirigeants",
    titreDocument: "Votre cap IA, en tête-à-tête · Axion-IA.com",
    carteStyle: "tuiles",
    hero: {
      surtitre: "Sur devis · partout en France",
      avant: "Votre cap IA, en ",
      accent: "tête-à-tête",
      apres: "",
      chapo:
        "Une journée avec un expert d’Axion-IA.com, sur vos vrais sujets, pour décider avec clarté.",
      pastilles: [],
      arche: "",
    },
    cartes: [
      {
        numero: "1",
        titre: "Coaching dirigeant",
        texte:
          "Une journée, parfois deux, rien que pour vous. Vous repartez avec une note de cadrage écrite sous 7 jours.",
      },
      {
        numero: "2",
        titre: "Vision IA stratégique",
        texte:
          "Le panorama de votre secteur et 5 à 10 leviers classés par impact et par urgence. Un déclic, pas un audit complet.",
      },
      {
        numero: "3",
        titre: "Coaching d’un collaborateur clé",
        texte:
          "Secrétariat, compta, vente : un cahier de prompts et un plan d’action bâtis sur ses vrais dossiers.",
      },
      {
        numero: "4",
        titre: "Conférence",
        texte:
          "Un temps fort devant vos dirigeants ou vos équipes, pour poser les repères sur l’IA.",
      },
    ],
    avant: [],
    apres: [],
  };
}
