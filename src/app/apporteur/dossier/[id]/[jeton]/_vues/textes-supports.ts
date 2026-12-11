// Les textes de l'onglet « Supports » (carte de visite). Français simple, aucune formule de pression,
// aucun « ! », aucune somme, aucun lieu. « Axion-IA.com » s'écrit en entier.

export const SUPPORTS_RESERVE = {
  titre: "Supports",
  texte:
    "Cette page est réservée aux apporteurs dont le contrat est signé. Si vous pensez que c'est une erreur, écrivez-nous depuis la page d'aide de votre espace.",
} as const;

export const SUPPORTS_BIENTOT = {
  titre: "Ma carte de visite",
  texte: "Bientôt disponible. Revenez dans quelques jours.",
} as const;

export const SUPPORTS_TEXTES = {
  titre: "Ma carte de visite",
  intro:
    "Votre carte de visite Axion-IA.com, prête à imprimer. Elle porte votre nom, vos coordonnées et un QR code qui mène à votre page sur le site, ou à l'accueil si votre page n'est pas en ligne.",
  recto: "Recto",
  verso: "Verso",
  accordTitre: "Votre mention",
  accordAide:
    "La mention s'accorde. Choisissez celle qui vous convient, puis mettez l'aperçu à jour.",
  accordM: "Apporteur d'affaires indépendant",
  accordF: "Apporteuse d'affaires indépendante",
  accordVerrouille: "Votre mention suit celle de votre page.",
  majApercu: "Mettre l'aperçu à jour",
  telechargerTitre: "Télécharger",
  telechargerAide:
    "Une seule carte de 85 × 55 mm, avec 3 mm de fond perdu. Les fichiers sont vectoriels, en haute qualité d'impression.",
  telechargerRecto: "Télécharger le recto",
  telechargerVerso: "Télécharger le verso",
  telechargerComplet: "Télécharger recto + verso (un seul fichier)",
  completAide: "Pour les imprimeurs qui acceptent un seul fichier de deux pages.",
  conseilsTitre: "Conseils d'impression",
  conseils: [
    "Demandez toujours une épreuve papier avant de lancer une série : les couleurs d'un écran et d'une imprimante diffèrent.",
    "Papier mat ou satiné, de 350 g environ. Évitez le vernis qui masque le QR code.",
    "Scannez le QR code de l'épreuve avec votre téléphone avant d'imprimer en nombre.",
    "Nos fichiers sont en couleurs écran (RVB) : l'imprimeur les convertit en couleurs d'impression (CMJN), d'où l'intérêt de l'épreuve papier.",
  ],
  guideTitre: "Commander mes cartes",
  guideIntro: "Cinq étapes, avec n'importe quel imprimeur en ligne.",
  guideEtapes: [
    "Choisissez « carte de visite », format 85 × 55 mm, impression recto verso.",
    "Importez le recto, puis le verso (ou le fichier recto + verso si l'imprimeur n'en accepte qu'un).",
    "Papier mat de 350 g environ, coins arrondis si vous le souhaitez. Évitez le vernis sur le QR code.",
    "Regardez bien l'aperçu avant de payer : nom, téléphone, e-mail, QR code, rien ne doit être coupé.",
    "Commandez 100 cartes pour commencer. Scannez d'abord le QR code d'une épreuve.",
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
