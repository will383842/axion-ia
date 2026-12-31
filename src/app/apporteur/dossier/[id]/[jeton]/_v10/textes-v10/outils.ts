/**
 * Les mots de « Mes outils » dans le nouvel espace. Les textes des pièces, les modes d'emploi et les
 * mentions viennent de `outils-communication`, jamais d'ici.
 */
import {
  MENTION_COLLABORATEUR,
  MENTION_COLLABORATRICE,
} from "@/features/apporteurs-reseau/textes-communs/statut";

export const TEXTES_OUTILS = {
  accroche: `Prêtes à l'emploi : téléchargez ou copiez, sans rien retoucher. La mention « ${MENTION_COLLABORATEUR} » y figure déjà.`,
  toutTelecharger: "Tout télécharger",
  toutContenu: "Images, logo et textes",
  preparation: "Préparation…",
  mention: "Votre mention, sur la bannière, la couverture et la signature",
  mentionM: MENTION_COLLABORATEUR,
  mentionF: MENTION_COLLABORATRICE,
  signature: "Ma signature d'e-mail",
  copierSignature: "Copier ma signature",
  ouColler: "Où la coller ?",
  logo: "Le logo",
  telechargerPng: "Télécharger (PNG)",
  logoVectoriel: "Logo vectoriel (SVG)",
  charte: "La charte et ses règles",
  charteAide: "6 pages, à enregistrer en PDF.",
  aVotreNom: "À votre nom",
  banniere: "Bannière LinkedIn",
  couverture: "Couverture Facebook",
  ouMettre: "Où la mettre ?",
  visuels: "Visuels à publier",
  story: "Story",
  individuel: "Individuel",
  publications: "Textes de publication",
  titreEtBio: "Titre LinkedIn et bio Instagram",
  bio: "Bio Instagram",
  titreLinkedin: "Titre de votre profil LinkedIn",
  telecharger: "Télécharger",
  copier: "Copier",
  copie: "Copié",
  ouCliquer: "Où cliquer ?",
  copieRefusee:
    "Votre navigateur a refusé la copie. Sélectionnez le texte ci-dessus, puis copiez-le à la main.",
  imagesEchec:
    "Les images n'ont pas pu se préparer. Rechargez la page ; si cela continue, écrivez-nous.",
  pageTitre: "Ma page web",
  pagePhrase: "Un texte prêt à publier, si vous le souhaitez. Vous pouvez le modifier librement.",
  pageEtiquette: "Texte prêt à publier",
  pageLien: "Mon QR code et ma page web",
} as const;
