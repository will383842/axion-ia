import type { ReseauKit } from "./types";
import { PHOTOS_PROFIL, VISUELS_PAR_RESEAU } from "./zones";

/** TikTok : pas de bannière (plan E2) ; la publication épinglée en tient lieu. Textes exacts du plan § 7.4. */
export const TIKTOK: ReseauKit = {
  cle: "tiktok",
  nom: "TikTok",
  ordre: 4,
  pourquoi: "Une présentation simple, pour qui vous découvre en vidéo.",
  dureeEstimee: "10 minutes",
  visuels: [...PHOTOS_PROFIL, ...VISUELS_PAR_RESEAU.tiktok],
  champs: [{ champ: "Bio", longueur: "court", max: 80, lienPermis: false }],
  champLien: "Site web",
  etapes: [
    {
      numero: 1,
      titre: "Téléchargez vos images",
      texte: "Votre photo de profil et votre image de présentation sont prêtes, à vos couleurs.",
      action: { type: "telecharger", visuels: ["photo-profil-texte", "publication-epinglee"] },
    },
    {
      numero: 2,
      titre: "Changez votre photo",
      texte: "Sur votre profil, touchez « Modifier le profil », puis « Changer la photo ».",
      repereEcran: "le bouton « Modifier le profil » sous votre nom",
    },
    {
      numero: 3,
      titre: "Ajoutez votre bio",
      texte: "Dans « Bio », collez ce texte.",
      action: { type: "copier", longueur: "court" },
    },
    {
      numero: 4,
      titre: "Ajoutez le lien de votre page",
      texte:
        "Si le champ « Site web » s'affiche, ajoutez-y votre page : {url}. Sinon, remplacez la deuxième phrase de votre bio par : {urlCourte}.",
      action: { type: "copier", longueur: "lien" },
    },
    {
      numero: 5,
      titre: "Épinglez votre présentation",
      texte: "Publiez l'image en mode photo, puis épinglez-la sur votre profil.",
      action: { type: "telecharger", visuels: ["publication-epinglee"] },
    },
  ],
  avertissements: [
    "Le lien cliquable de TikTok s'ouvre aux comptes professionnels ou à partir de 1 000 abonnés.",
    "TikTok n'a pas de bannière : la publication épinglée en haut de votre profil en tient lieu.",
  ],
};
