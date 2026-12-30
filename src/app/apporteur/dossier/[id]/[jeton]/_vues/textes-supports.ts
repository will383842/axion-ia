// Les textes de l'onglet « Supports » (carte de visite). Français simple, aucune formule de pression,
// aucun « ! », aucune somme, aucun lieu. « Axion-IA.com » s'écrit en entier.

import {
  MENTION_COLLABORATEUR,
  MENTION_COLLABORATRICE,
} from "@/features/apporteurs-reseau/textes-communs/statut";

/** L'écran « Réservé » : un message par cause. Seul « non-signe » parle du contrat. */
export const SUPPORTS_RESERVE = {
  eteinte: {
    pastille: "Bientôt",
    titre: "Supports",
    texte:
      "Cette page n'est pas ouverte pour le moment. Votre contrat n'est pas en cause. Revenez dans quelques jours ; si elle reste fermée, écrivez-nous depuis la page d'aide de votre espace.",
  },
  exemple: {
    pastille: "Exemple",
    titre: "Supports",
    texte:
      "Ceci est un lien d'exemple : cette page ne s'y ouvre pas. Ouvrez-la depuis votre propre lien personnel.",
  },
  lien: {
    pastille: "Réservé",
    titre: "Supports",
    texte:
      "Ce lien ne permet pas d'ouvrir cette page. Utilisez le lien personnel qui vous a été envoyé par e-mail.",
  },
  restreint: {
    pastille: "Réservé",
    titre: "Supports",
    texte:
      "Votre espace est en accès limité : cette page n'y est plus ouverte. Pour toute question, écrivez-nous depuis la page d'aide de votre espace.",
  },
  "non-signe": {
    pastille: "Réservé",
    titre: "Supports",
    texte:
      "Cette page s'ouvre une fois votre contrat signé. Si vous pensez que votre contrat est déjà signé, écrivez-nous depuis la page d'aide de votre espace.",
  },
} as const;

export const SUPPORTS_BIENTOT = {
  titre: "Ma carte de visite",
  texte: "Bientôt disponible. Revenez dans quelques jours.",
} as const;

export const SUPPORTS_TEXTES = {
  titre: "Ma carte de visite",
  intro: "Son QR code mène à votre page, ou à l'accueil si elle n'est pas en ligne.",
  recto: "Recto",
  verso: "Verso",
  accordTitre: "Vous êtes…",
  accordAide:
    "Touchez votre choix : la carte prend ses couleurs (prune et or, ou vert et anis) et sa mention. Tant que vous n'avez pas choisi, elle reste neutre.",
  choixF: "Collaboratrice",
  choixM: "Collaborateur",
  accordM: MENTION_COLLABORATEUR,
  accordF: MENTION_COLLABORATRICE,
  accordVerrouille: "Votre mention suit celle de votre page.",
  majApercu: "Mettre l'aperçu à jour",
  telechargerTitre: "Télécharger",
  telechargerAide:
    "Une seule carte de 85 × 55 mm, avec 1,5 mm de fond perdu (fichier de 88 × 58 mm). Les fichiers sont vectoriels, en haute qualité d'impression.",
  telechargerRecto: "Télécharger le recto",
  telechargerVerso: "Télécharger le verso",
  telechargerComplet: "Télécharger recto + verso",
  completAide: "Pour les imprimeurs qui acceptent un seul fichier de deux pages.",
  conseilsTitre: "Conseils d'impression",
  conseilsReplie: "Conseils pour commander et imprimer",
  conseils: [
    "Demandez toujours une épreuve papier avant de lancer une série : les couleurs d'un écran et d'une imprimante diffèrent.",
    "Papier mat ou satiné, de 350 g environ. Évitez le vernis qui masque le QR code.",
    "Scannez le QR code de l'épreuve avec votre téléphone avant d'imprimer en nombre.",
    "Nos fichiers sont en couleurs écran (RVB) : les couleurs imprimées peuvent légèrement différer, d'où l'intérêt de l'épreuve papier.",
  ],
  guideTitre: "Commander mes cartes",
  guideIntro: "Cinq étapes, avec n'importe quel imprimeur en ligne.",
  guideEtapes: [
    "Choisissez « carte de visite », format 85 × 55 mm, impression recto verso.",
    "Importez le PDF tel quel, sans le modifier : le recto, puis le verso (ou le fichier recto + verso si l'imprimeur n'en accepte qu'un).",
    "Papier mat de 350 g environ, coins arrondis si vous le souhaitez. Évitez le vernis sur le QR code.",
    "Vérifiez l'aperçu de l'imprimeur avant de payer : nom, téléphone, e-mail, QR code, rien ne doit être coupé.",
    "Commencez par une petite quantité. Scannez d'abord le QR code d'une épreuve.",
  ],
  consoleSansCode:
    "Cet apporteur n'a pas encore consulté Mes supports. Sa carte de visite apparaîtra ici dès sa première visite dans cet onglet de son espace.",
  consoleSansCodeAide:
    "Le code de la carte (celui du QR code) est créé automatiquement quand l'apporteur ouvre Mes supports pour la première fois ; la console ne le crée jamais à sa place.",
  consoleLecture:
    "Aperçu en lecture seule. Les téléchargements se font depuis l'espace de l'apporteur.",
  retour: "← Retour à mon espace",
  apercuAlt: "Aperçu de la carte",
} as const;
