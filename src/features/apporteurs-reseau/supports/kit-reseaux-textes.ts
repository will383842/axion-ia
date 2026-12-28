// Les textes de « Mon kit réseaux ». Phrases courtes, aucun point d'exclamation, « Axion-IA.com » en entier,
// « collaborateur / collaboratrice » seulement. Le descriptif est le MÊME sur tous les réseaux.

/** À l'affichage seulement : un guillemet ou un « ? » ne reste jamais seul à la ligne. */
export const insecable = (texte: string): string =>
  texte.replace(/« /g, "«\u00a0").replace(/ (?=[»?])/g, "\u00a0");

export const KIT_RESEAUX = {
  famille: {
    titre: "Mon kit réseaux sociaux",
    quand: "Bannière et photo de profil, à votre nom, pour chaque réseau social.",
    format: "Parcours pas à pas et images",
    ouvrir: "Tout le kit : images, étapes, textes",
    pastille: "Mon kit",
  },
  titre: "Mon kit réseaux sociaux",
  intro: "Vos images à votre nom, réseau social par réseau social. Prenez ce qui vous sert.",
  /** Dans le cadre de l'image, le temps qu'elle se prépare. */
  apercuPrepare: "Préparation…",
  apercuIndisponible: "Aperçu indisponible, actualisez la page",
  etapesEtTextes: "Étapes et textes à copier",
  retour: "Retour à Mes supports",
  reseauxTitre: "Choisissez un réseau social",
  etapesTitre: "Le parcours pas à pas",
  etapesBientot: "Les étapes de ce réseau social arrivent bientôt.",
  duree: (d: string) => `Compter ${d}.`,
  textesTitre: "Vos textes à copier",
  textesAide: "Copiez chaque texte tel quel dans le champ indiqué.",
  champ: (nom: string, max: number) => `Champ « ${nom} » (${max} caractères au plus)`,
  imagesBientot: "Les images de ce réseau social arrivent bientôt.",
  pasDeKit: {
    "page-hors-ligne": "Votre kit s'ouvre quand votre page est en ligne.",
    "sans-accord": "Indiquez-le dans Ma page web : collaborateur ou collaboratrice.",
    indisponible: "Votre kit n'est pas disponible pour le moment. Revenez dans quelques minutes.",
  },
  /** Kit « sans page » : prénom seul, accueil d'Axion-IA.com ; la photo de la fiche dès qu'elle est envoyée et acceptée. */
  sansPage: {
    ligne: "Avec votre page, vos visuels porteront votre photo et un lien à votre nom.",
    lignePhoto:
      "Vos visuels portent déjà votre photo. Avec votre page en ligne, ils auront un lien à votre nom.",
    imagesAidePhoto:
      "Générées avec votre prénom et votre photo, aux couleurs d'Axion-IA.com. Le logo d'Axion-IA.com n'est jamais modifié.",
    creer: "Créer ma page web",
    refus: "Votre page reste possible à tout moment :",
    creerDiscret: "Créer ma page web",
    lienTitre: "Le lien d'Axion-IA.com",
    lienAide: "À placer dans le champ « site web » ou « lien » de chaque réseau social.",
    imagesAide:
      "Générées avec votre prénom, aux couleurs d'Axion-IA.com. Le logo d'Axion-IA.com n'est jamais modifié.",
  },
  etape: (n: number) => `Étape ${n}`,
  repere: (r: string) => `À repérer : ${r}.`,
  lienTitre: "Le lien de votre page",
  lienAide: "À placer dans le champ « site web » ou « lien » de chaque réseau social.",
  imagesTitre: "Vos images",
  imagesAide:
    "Générées à votre nom, aux couleurs de votre page. Le logo d'Axion-IA.com n'est jamais modifié.",
  telecharger: "Télécharger l'image",
  photoRequise:
    "Cette image s'affiche dès que votre photo est validée sur votre page (Ma page web).",
  promptTitre: "Un prompt pour optimiser ma photo",
  promptAide:
    "Copiez ce texte dans l'outil d'image de votre choix, avec votre photo. Votre visage n'est jamais changé.",
  prompt:
    "Améliore cette photo de profil professionnelle : lumière douce et naturelle, fond uni et sobre, cadrage serré sur les épaules, netteté sur le regard. Ne modifie jamais mon visage : mêmes traits, même expression, même teint, même coiffure, aucun lissage de la peau. Garde un rendu réaliste, sans filtre ni effet artistique.",
  promptEtiquette: "Texte à copier",
  bientot: "Bientôt disponible. Revenez dans quelques jours.",
} as const;
