/** Textes de l'écran « Ma photo » (E-20, lot DS-18). Tout ce qui se lit vit ici. Jamais de « ! », jamais de décompte. */
import type { EtatPhotoEspace } from "@/server/equipe/photo-auto/etats";

export const TEXTES_PHOTO_V10 = {
  titre: "Ma photo",
  intro:
    "Votre photo apparaît dans votre espace, sur votre page publique et dans vos images pour les réseaux. Elle n'apparaît jamais sur votre carte de visite.",
  photoActuelle: "Votre photo",
  sansPhoto: "Vous n'avez pas encore de photo. Vos initiales s'affichent à la place.",
  conseil: "Un seul visage, de face, bien net, sans texte. 8 Mo au plus.",
  choisir: "Choisir une photo",
  changer: "Changer de photo",
  preparation: "Préparation de la photo…",
  tropLourde: "Cette photo est trop lourde. Choisissez-en une autre.",
  apercuAlt: "Aperçu de la photo choisie",
  actuelleAlt: "Votre photo actuelle",
  enregistrer: "Enregistrer",
  apercuCercle: "Elle sera affichée en cercle.",
  /** Dite AVANT le dépôt : qui examine la photo (information de la personne). */
  examen:
    "Une intelligence artificielle examine votre photo avant sa mise en ligne. Une personne d'Axion-IA.com peut la revoir : écrivez-nous.",
  prendre: "Prendre une photo",
  verificationTitre: "Vérification en cours",
  verification: "Nous regardons si la photo convient. Cela prend quelques secondes.",
  /** Ajoutée aux messages d'attente ou de refus, seulement à qui a déjà une photo. */
  resteEnPlace: "Votre photo actuelle reste en place.",
  actualiser: "Voir le résultat",
  endroitsTitre: "Où elle apparaît",
  endroits: {
    espace: "Votre espace",
    page_publique: "Votre page publique",
    images_reseaux: "Vos images pour les réseaux",
  },
  revenir: "Revenir à ma photo précédente",
  retirer: "Retirer ma photo",
  retirerQuestion: "Retirer votre photo ?",
  retirerExplication:
    "Vos initiales s'affichent à la place. Vous pourrez en choisir une autre quand vous voulez.",
  retirerExplicationFerme: "Vos initiales s'affichent à la place.",
  retirerConfirmer: "Oui, retirer ma photo",
  retraitFait: "Votre photo est retirée. Vos initiales s'affichent à sa place.",
  retireeParAxion:
    "Votre photo a été retirée de votre page par l'équipe d'Axion-IA.com. Vous pouvez en choisir une autre, ou revenir à la précédente si elle est proposée.",
  retireeParAxionFerme: "Votre photo a été retirée de votre page par l'équipe d'Axion-IA.com.",
  retireeParAxionRemise:
    "L'équipe d'Axion-IA.com a retiré votre dernière photo. Votre photo précédente est de nouveau en place. Vous pouvez en choisir une autre quand vous voulez.",
  refusGenerique:
    "Cette photo n'a pas pu être lue. Choisissez un fichier JPEG, PNG ou WebP, plus net.",
  limite:
    "Vous avez déjà changé votre photo 3 fois aujourd'hui. Vous pourrez la changer de nouveau demain.",
  reessayerPlusTard: "Réessayez dans quelques minutes.",
  aucunePrecedente: "Aucune photo précédente n'est disponible.",
  partoutAvecPage:
    "Elle apparaît dans votre espace, sur votre page publique et dans vos images pour les réseaux.",
  partoutSansPage: "Elle apparaît dans votre espace et dans vos images pour les réseaux.",
  retourFait: "Votre photo précédente est de nouveau en place partout.",
  sansFiche: "Votre photo s'ajoute depuis Ma page web.",
  lienMaPage: "Aller à Ma page web",
  mention:
    "En enregistrant, vous acceptez que cette photo apparaisse sur votre page publique et dans vos images pour les réseaux. Vous pouvez la retirer à tout moment.",
  etatsLibelle: "Où en est ma photo",
} as const;

/** Titre court de chacun des 9 états (une pastille + un mot, jamais la couleur seule). */
export const TITRE_ETAT: Readonly<Record<EtatPhotoEspace, string>> = {
  sans_photo: "Pas encore de photo",
  photo_en_place: "Photo en place",
  verification_en_cours: "Vérification en cours",
  mise_a_jour_partout: "Photo mise à jour partout",
  a_refaire: "Photo à refaire",
  limite_du_jour: "Limite du jour atteinte",
  verification_indisponible: "Vérification indisponible",
  retiree_par_moi: "Photo retirée",
  retiree_par_axion: "Photo retirée par Axion-IA.com",
};

/** Textes de l'écran « Photos récentes » (DS-25) : l'historique de SES photos, sans image, sans nom ni chemin. */
export const TEXTES_PHOTOS_RECENTES_V10 = {
  titre: "Photos récentes",
  intro: "Voici vos derniers envois et leur résultat. Les images ne sont pas affichées ici.",
  vide: "Vous n'avez pas encore envoyé de photo. Quand ce sera fait, elle apparaîtra ici.",
  lienMaPhoto: "Retour à Ma photo",
  listeLibelle: "Vos dernières photos",
  le: "le",
  /** Libellé de chaque état d'une photo de l'historique (liste fermée ; tout autre état : `autre`). */
  etats: {
    publiee: "En place",
    precedente: "Photo précédente",
    retiree: "Retirée",
    refusee: "À refaire",
    non_publiee: "Non publiée",
    en_examen: "Vérification en cours",
    autre: "Enregistrée",
  },
} as const;
