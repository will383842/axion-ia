import type { ReseauKit } from "./types";
import { PHOTOS_PROFIL, VISUELS_PAR_RESEAU } from "./zones";

/** Instagram : pas de bannière (plan E2) ; la publication épinglée en tient lieu. Textes exacts du plan § 7.2. */
export const INSTAGRAM: ReseauKit = {
  cle: "instagram",
  nom: "Instagram",
  ordre: 2,
  pourquoi: "Une page claire, avec le lien de votre page en un geste.",
  dureeEstimee: "10 minutes",
  visuels: [...PHOTOS_PROFIL, ...VISUELS_PAR_RESEAU.instagram],
  champs: [{ champ: "Bio", longueur: "moyen", max: 150, lienPermis: false }],
  champLien: "Liens",
  etapes: [
    {
      numero: 1,
      titre: "Téléchargez vos images",
      texte:
        "Votre photo de profil, votre publication de présentation et la couverture « À la une » sont prêtes, à vos couleurs.",
      action: {
        type: "telecharger",
        visuels: ["photo-profil-texte", "publication-epinglee", "a-la-une"],
      },
    },
    {
      numero: 2,
      titre: "Changez votre photo de profil",
      texte:
        "Sur votre profil, touchez « Modifier le profil », puis « Modifier la photo ». Prenez l'image avec « Axion-IA.com » écrit : il se lit mieux en petit.",
      repereEcran: "le bouton « Modifier le profil » sous votre nom",
    },
    {
      numero: 3,
      titre: "Ajoutez votre bio",
      texte: "Dans « Bio », collez ce texte.",
      action: { type: "copier", longueur: "moyen" },
    },
    {
      numero: 4,
      titre: "Ajoutez le lien de votre page",
      texte: "Dans « Liens », ajoutez l'adresse de votre page : {url}.",
      action: { type: "copier", longueur: "lien" },
    },
    {
      numero: 5,
      titre: "Publiez votre présentation",
      texte:
        "Publiez l'image de présentation, puis touchez « … » et « Épingler sur votre profil ». Elle sert de bannière.",
      action: { type: "telecharger", visuels: ["publication-epinglee"] },
    },
    {
      numero: 6,
      titre: "Une story à la une, si vous le souhaitez",
      texte:
        "Publiez cette image de présentation en story, ajoutez-la « À la une » sous le nom « Moi », avec la couverture fournie.",
      action: { type: "telecharger", visuels: ["a-la-une"] },
    },
  ],
  avertissements: [
    "Instagram n'a pas de bannière : la publication épinglée en haut de votre profil en tient lieu.",
  ],
};
