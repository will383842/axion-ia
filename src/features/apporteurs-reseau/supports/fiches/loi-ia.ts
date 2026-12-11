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
 * Aucun prix, aucun remboursement : la règle de remboursement reste dans S03 seule ; la Journée IA n'est citée que comme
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
      avant: "Vos équipes utilisent ChatGPT ? La loi européenne ",
      accent: "vous concerne déjà",
      apres: "",
      chapo: `Depuis le ${dateEnToutesLettres(D.interdictionsEtMaitrise)}, toute entreprise dont les salariés utilisent l’IA au travail doit agir pour qu’ils sachent s’en servir. Quelle que soit sa taille.`,
      pastilles: ["Déjà en vigueur", "Toutes les tailles", "Aucun certificat imposé"],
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
          "Un assistant automatique répond à vos clients",
          "Un logiciel trie vos CV",
        ],
      },
    ],
    cartes: [
      {
        numero: "1",
        etiquette: dateEnToutesLettres(D.interdictionsEtMaitrise),
        titre: "Former vos équipes",
        texte: "Chacun doit savoir se servir de l’IA et en connaître les risques.",
        pastille: "En vigueur",
      },
      {
        numero: "2",
        etiquette: dateEnToutesLettres(D.applicationGenerale),
        titre: "Dire quand c’est une IA",
        texte:
          "Vous diffusez une image, une vidéo ou un son truqués par IA : signalez-le. Pour un assistant qui répond à vos clients, l’obligation pèse d’abord sur l’éditeur ; l’afficher reste le plus sûr.",
        pastille: "En vigueur",
      },
      {
        numero: "3",
        etiquette: dateEnToutesLettres(D.usagesSensibles),
        titre: "Décisions sur des personnes",
        texte:
          "Tri de CV, évaluation des salariés, crédit aux particuliers : un humain contrôle, les personnes sont informées.",
        pastille: "À venir",
      },
      {
        numero: "4",
        etiquette: dateEnToutesLettres(D.produitsReglementes),
        titre: "Pour les fabricants",
        texte:
          "IA intégrée à des machines ou à des dispositifs médicaux : surtout pour les fabricants.",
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
              "Faux : elle a été réécrite en 2026. Vous devez agir, sans avoir à répondre du niveau de chaque salarié.",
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
            "Lister vos outils, fixer les règles, former, garder une trace. La Journée IA lance ces quatre gestes dans vos locaux : vos équipes sont formées l’après-midi, chaque participant reçoit une attestation. Ce n’est ni une obligation ni une certification.",
        },
      },
    ],
    appel: APPEL_DIAGNOSTIC,
    bonus: `${LOI_IA_NOTE_MARQUAGE}\n${MENTION_LOI_IA}`,
  };
}
