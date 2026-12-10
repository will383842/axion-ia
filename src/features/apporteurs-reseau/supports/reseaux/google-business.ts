import type { ReseauKit } from "./types";
import { VISUELS_PAR_RESEAU } from "./zones";

/**
 * Google : la fiche D'AXION-IA.COM, pas celle de la personne (GOOGLE-BUSINESS-AUDIT § 3.1 et § 5.7). Google exclut
 * « les agents de génération de prospects pour les sociétés » : aucune fiche au nom d'un collaborateur. Le kit dit
 * comment FAIRE CONNAÎTRE la fiche officielle, transmettre son lien d'avis après une mission, envoyer des photos
 * réelles et accepter la photo d'équipe. Seul `gbp-photo` est montré à la personne : `gbp-logo` et `gbp-couverture`
 * sont des visuels de la console, pour Will. Aucun champ de texte à coller.
 */
export const GOOGLE_BUSINESS: ReseauKit = {
  cle: "google-business",
  nom: "Google (fiche d’Axion-IA.com)",
  ordre: 5,
  pourquoi: "Une seule fiche Google, celle d’Axion-IA.com. Voici comment la faire connaître.",
  dureeEstimee: "5 minutes",
  visuels: VISUELS_PAR_RESEAU["google-business"].filter((v) => !v.reserveConsole),
  champs: [],
  champLien: "Vos réseaux ou votre signature",
  etapes: [
    {
      numero: 1,
      titre: "Partagez la fiche",
      texte: "Ajoutez le lien de la fiche d’Axion-IA.com à vos réseaux ou à votre signature.",
      action: { type: "copier", longueur: "lien-fiche-google" },
    },
    {
      numero: 2,
      titre: "Après une mission, transmettez le lien d’avis",
      texte:
        "Quand Axion-IA.com a réalisé une mission chez un dirigeant que vous avez présenté, envoyez-lui ce lien. Faites-le pour tous, sans rien offrir en échange, et laissez-le écrire seul.",
      action: { type: "copier", longueur: "lien-avis-google" },
    },
    {
      numero: 3,
      titre: "Ne laissez pas d’avis vous-même",
      texte:
        "Votre contrat vous lie à Axion-IA.com : Google retire ces avis, et peut restreindre la fiche.",
    },
    {
      numero: 4,
      titre: "Envoyez vos photos de Journée IA",
      texte:
        "Des photos réelles, avec l’accord écrit des personnes visibles. Axion-IA.com les publie.",
    },
    {
      numero: 5,
      titre: "Votre photo d’équipe",
      texte: "Si vous l’acceptez, Axion-IA.com publie votre photo d’équipe sur sa fiche.",
      action: { type: "telecharger", visuels: ["gbp-photo"] },
    },
  ],
  avertissements: [
    "Ne créez pas de fiche Google à votre nom pour présenter Axion-IA.com : Google l’interdit et la suspend. La fiche d’Axion-IA.com est la seule.",
  ],
};
