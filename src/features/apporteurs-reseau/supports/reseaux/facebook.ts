import { PHOTOS_PROFIL, VISUELS_PAR_RESEAU } from "./zones";
import type { ReseauKit } from "./types";

/**
 * Facebook (profil personnel) : plan § 4.2 (dimensions), § 5 (champs), § 7.1 (parcours, textes exacts).
 * Les visuels viennent de `zones.ts` (un seul endroit où corriger une dimension) ; la photo de profil est la
 * photo commune, référencée, jamais redessinée ici.
 */
export const FACEBOOK: ReseauKit = {
  cle: "facebook",
  nom: "Facebook",
  ordre: 1,
  pourquoi: "Vos proches et vos contacts voient tout de suite ce que vous faites.",
  dureeEstimee: "10 minutes",
  visuels: [...PHOTOS_PROFIL, ...VISUELS_PAR_RESEAU.facebook],
  champs: [{ champ: "Intro, bio", longueur: "court", max: 101, lienPermis: false }],
  champLien: "Liens",
  etapes: [
    {
      numero: 1,
      titre: "Téléchargez vos images",
      texte:
        "Votre couverture et votre photo de profil sont prêtes, à vos couleurs. La même image sert sur téléphone et sur ordinateur.",
      action: {
        type: "telecharger",
        visuels: ["banniere-telephone", "photo-profil"],
      },
    },
    {
      numero: 2,
      titre: "Changez votre photo de profil",
      texte:
        "Sur votre profil, touchez votre photo, puis « Choisir une photo de profil ». Prenez celle que vous venez de télécharger.",
      repereEcran: "l'icône appareil photo sur votre photo",
    },
    {
      numero: 3,
      titre: "Posez votre bannière",
      texte:
        "Touchez « Modifier » sur la photo de couverture, puis « Importer une photo ». Prenez la couverture téléchargée.",
    },
    {
      numero: 4,
      titre: "Ajoutez votre texte",
      texte: "Touchez « Modifier les infos » (ou « Ajouter une bio ») et collez ce texte.",
      action: { type: "copier", longueur: "court" },
    },
    {
      numero: 5,
      titre: "Ajoutez le lien de votre page",
      texte: "Dans « Liens », ajoutez l'adresse de votre page : {url}.",
      action: { type: "copier", longueur: "lien" },
    },
  ],
  avertissements: [
    "Facebook n'accepte qu'une seule couverture : celle-ci est composée pour s'afficher en entier sur téléphone et sur ordinateur.",
    "Le lien se place dans « Liens », jamais dans la bio.",
  ],
};
