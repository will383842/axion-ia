import type { ReseauKit } from "./types";
import { PHOTOS_PROFIL, VISUELS_PAR_RESEAU } from "./zones";

/**
 * Kit LinkedIn (plan § 4.3, § 5, § 7.3, § 8.3). Parcours facultatif : rien n'y est une obligation.
 * `PHOTOS_PROFIL[0]` est la photo avec logo ; les deux ids de bannière (ordinateur, téléphone) servent la même image.
 */
export const LINKEDIN: ReseauKit = {
  cle: "linkedin",
  nom: "LinkedIn",
  ordre: 3,
  pourquoi: "Les dirigeants vous trouvent et voient votre rôle chez Axion-IA.com.",
  dureeEstimee: "15 minutes",
  visuels: [...VISUELS_PAR_RESEAU.linkedin, ...PHOTOS_PROFIL],
  champs: [
    { champ: "Titre", longueur: "titre", max: 220, lienPermis: false },
    { champ: "Infos", longueur: "long", max: 2600, lienPermis: true },
  ],
  champLien: "Coordonnées → Site web",
  etapes: [
    {
      numero: 1,
      titre: "Téléchargez vos images",
      texte:
        "Votre bannière et votre photo de profil sont prêtes, à vos couleurs. La même bannière sert sur ordinateur et sur téléphone.",
      action: {
        type: "telecharger",
        visuels: ["banniere-ordinateur", "photo-profil"],
      },
    },
    {
      numero: 2,
      titre: "Changez votre photo de profil",
      texte: "Sur votre profil, touchez votre photo, puis « Ajouter une photo ».",
      repereEcran: "votre photo, en haut à gauche de votre profil",
    },
    {
      numero: 3,
      titre: "Posez votre bannière",
      texte:
        "Touchez le crayon sur l'image de fond, puis « Changer la photo ». Prenez la bannière téléchargée.",
      repereEcran: "le crayon sur l'image de fond",
    },
    {
      numero: 4,
      titre: "Ajoutez votre titre",
      texte: "Touchez le crayon de votre présentation. Dans « Titre », collez ce texte.",
      action: { type: "copier", longueur: "titre" },
      repereEcran: "le crayon de votre présentation",
    },
    {
      numero: 5,
      titre: "Ajoutez votre texte Infos",
      texte: "Dans « Infos », collez ce texte : il se termine par le lien de votre page.",
      action: { type: "copier", longueur: "long" },
    },
    {
      numero: 6,
      titre: "Ajoutez le lien de votre page",
      texte:
        "Dans « Coordonnées », ajoutez l'adresse de votre page ({url}) dans « Site web », type Personnel.",
      action: { type: "copier", longueur: "lien" },
    },
  ],
  avertissements: [
    "LinkedIn n'accepte qu'une seule bannière : celle-ci est composée pour rester lisible sur ordinateur et sur téléphone.",
  ],
};
