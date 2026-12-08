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
  imprimeur: "Pour l'imprimeur (PDF, 2 pages)",
  imprimeurAide: "Carte de 85 × 55 mm avec 3 mm de fond perdu. À envoyer tel quel à un imprimeur.",
  planche: "Planche A4 (PDF, 2 pages)",
  plancheAide:
    "Dix cartes par feuille, avec les traits de coupe. Pour une impression à la maison ou en reprographie.",
  conseilsTitre: "Conseils d'impression",
  conseils: [
    "Demandez toujours une épreuve papier avant de lancer une série : les couleurs d'un écran et d'une imprimante diffèrent.",
    "Papier mat ou satiné, de 350 g environ. Évitez le vernis qui masque le QR code.",
    "Scannez le QR code de l'épreuve avec votre téléphone avant d'imprimer en nombre.",
    "Sur la planche A4, imprimez en recto verso, retournement sur le bord long, puis découpez sur les traits.",
  ],
  consoleSansCode:
    "Cet apporteur n'a pas encore ouvert l'onglet Supports : aucun code de carte n'existe.",
  consoleLecture:
    "Aperçu en lecture seule. Les téléchargements se font depuis l'espace de l'apporteur.",
  retour: "← Retour à mon espace",
  apercuAlt: "Aperçu de la carte",
} as const;
