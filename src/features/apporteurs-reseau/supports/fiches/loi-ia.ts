import type { FicheTextes } from "../types";
import { APPEL_DIAGNOSTIC } from "./commun";
import {
  LOI_IA_FAITS,
  LOI_IA_MENTION,
  LOI_IA_NOTE_MARQUAGE,
  LOI_IA_SANCTIONS_INTERDITES,
  LOI_IA_SANCTIONS_SUITE,
  dateEnToutesLettres,
} from "./loi-ia-faits";

const D = LOI_IA_FAITS.dates;

/** Le jour où les faits ont été vérifiés : la valeur vit dans `LOI_IA_FAITS`, ici seulement un alias. */
export const DATE_VERIFICATION_LOI_IA: string = LOI_IA_FAITS.miseAJour;

/** La mention en petit de S04 (8 pt, fond clair) : information générale, date, texte cité. */
export const MENTION_LOI_IA: string = LOI_IA_MENTION;

/**
 * S04 : les textes de `TEXTES-CLIENTS-CLARTE.md` § S04 (faits vérifiés le 09/12/2026, sources officielles).
 * Aucun prix, aucune garantie : la garantie reste dans S03 seule ; la Journée IA n'est citée que comme
 * moyen de lancer les quatre gestes.
 */
export function ficheLoiIa(): FicheTextes {
  return {
    cle: "loi-ia",
    titreDocument: "La loi européenne sur l’IA · Axion-IA.com",
    carteStyle: "frise",
    hauteurHero: 60,
    hauteurCarte: 46,
    hero: {
      avant: "La loi européenne sur l’IA, ",
      accent: "ce qu’elle vous demande",
      apres: "",
      chapo:
        "Vos équipes se servent de l’IA au travail ? Votre entreprise est concernée, quelle que soit sa taille.",
      pastilles: ["Déjà en vigueur", "Toutes les entreprises", "Aucun certificat imposé"],
      arche: "",
    },
    avant: [
      {
        type: "test",
        titre: "Êtes-vous ",
        accent: "concerné ?",
        sous: "Une seule case suffit.",
        items: [
          "Vos salariés utilisent ChatGPT ou Copilot",
          "Un chatbot répond à vos clients",
          "Un logiciel d’IA trie vos CV",
        ],
      },
    ],
    cartes: [
      {
        numero: "1",
        etiquette: dateEnToutesLettres(D.interdictionsEtMaitrise),
        titre: "Former vos équipes",
        texte: "Agir pour que chacun sache utiliser l’IA et en connaisse les risques.",
        pastille: "En vigueur",
      },
      {
        numero: "2",
        etiquette: dateEnToutesLettres(D.applicationGenerale),
        titre: "Dire quand c’est une IA",
        texte:
          "Signaler image, vidéo ou son truqués par IA. Chatbot : l’obligation pèse d’abord sur l’éditeur ; l’afficher reste le plus sûr.",
        pastille: "En vigueur",
      },
      {
        numero: "3",
        etiquette: dateEnToutesLettres(D.usagesSensibles),
        titre: "Usages sensibles",
        texte:
          "Tri de CV, évaluation des salariés, crédit aux particuliers : contrôle humain, personnes informées.",
        pastille: "À venir",
      },
      {
        numero: "4",
        etiquette: dateEnToutesLettres(D.produitsReglementes),
        titre: "Produits réglementés",
        texte: "IA intégrée à des machines ou dispositifs médicaux : surtout les fabricants.",
        pastille: "À venir",
      },
    ],
    apres: [
      {
        type: "vrai-faux",
        titre: "Ce qu’on entend, ",
        accent: "et ce qui est vrai",
        items: [
          {
            affirmation: "« Il faut un certificat. »",
            reponse:
              "Faux : ni certificat, ni organisme agréé, ni durée imposée. Garder une trace interne est conseillé.",
          },
          {
            affirmation: "« C’est pour les grandes entreprises. »",
            reponse:
              "Faux : la règle vaut pour toutes. Les PME ont des allègements, pas une dispense.",
          },
          {
            affirmation: "« La règle a été supprimée. »",
            reponse:
              "Faux : reformulée en 2026, il faut agir sans avoir à répondre d’un niveau précis pour chacun.",
          },
        ],
      },
      {
        type: "duo",
        clair: {
          titre: "Les sanctions",
          texte: LOI_IA_SANCTIONS_INTERDITES,
          detail: LOI_IA_SANCTIONS_SUITE,
        },
        sombre: {
          titre: "Par où commencer",
          texte:
            "Lister vos outils, fixer les règles, former, garder une trace. La Journée IA lance ces quatre gestes dans vos locaux, sans être une obligation ni une certification.",
        },
      },
    ],
    appel: APPEL_DIAGNOSTIC,
    bonus: `${LOI_IA_NOTE_MARQUAGE}\n${MENTION_LOI_IA}`,
  };
}
