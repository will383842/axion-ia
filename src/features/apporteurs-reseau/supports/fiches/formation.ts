import type { FicheTextes } from "../types";
import { APPEL_DIAGNOSTIC } from "./commun";

/**
 * S05 : les textes de `TEXTES-CLIENTS-CLARTE.md` § S05. Aucun montant (sur devis, par groupe) ; jamais de
 * déduction Journée IA, de financement ni de certification sur cette fiche.
 */
export function ficheFormation(): FicheTextes {
  return {
    cle: "formation",
    titreDocument: "Former vos équipes à l’IA · Axion-IA.com",
    carteStyle: "etapes",
    hero: {
      surtitre: "La formation IA d’Axion-IA.com, partout en France",
      avant: "Vos équipes apprennent l’IA sur leurs ",
      accent: "propres dossiers",
      apres: "",
      chapo:
        "Pas de démonstration : chacun travaille sur ses vrais dossiers. Exemple : un commercial apprend à préparer ses relances clients à partir de ses vrais e-mails.",
      pastilles: [
        "2 à 15 personnes par groupe",
        "4 h, 1 jour ou 2 jours",
        "Dans vos locaux ou à distance",
      ],
      arche: "IA",
    },
    cartes: [
      {
        numero: "1",
        etiquette: "Pour tous",
        titre: "Formation générale",
        texte:
          "Une première prise en main pour toute l’équipe, même sans aucune expérience. 4 h, 1 jour ou 2 jours.",
      },
      {
        numero: "2",
        etiquette: "Par métier",
        titre: "Formation par métier",
        texte:
          "Chaque service s’exerce sur ses propres tâches : commerciaux, RH, marketing, finance, achats, juridique, relation client, informatique, production. 1 ou 2 jours.",
      },
      {
        numero: "3",
        etiquette: "Par secteur",
        titre: "Formation par secteur",
        texte:
          "Des cas tirés de votre activité, avec ses règles et son vocabulaire : BTP, commerce, industrie, santé, immobilier, hôtellerie-restauration, banque-assurance, transport-logistique. 1 ou 2 jours.",
      },
    ],
    avant: [],
    apres: [
      {
        type: "mise-en-avant",
        grand: "Sur devis",
        sous: "par groupe",
        titre: "Chacun repart avec ses ",
        accent: "méthodes et son attestation",
        texte:
          "Des méthodes déjà appliquées à ses dossiers, et une attestation individuelle. Prix par groupe, jamais par personne.",
      },
    ],
    appel: APPEL_DIAGNOSTIC,
    mise: {
      gauche:
        "Nous choisissons avec vous le type de formation et sa durée, puis nous formons vos équipes.",
      droite: "Sur devis",
    },
  };
}
