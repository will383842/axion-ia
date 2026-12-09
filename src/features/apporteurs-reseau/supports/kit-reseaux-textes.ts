// Les textes de « Mon kit réseaux ». Phrases courtes, aucun point d'exclamation, « Axion-IA.com » en entier,
// « collaborateur / collaboratrice » seulement. Le descriptif est le MÊME sur tous les réseaux.

export type AccordKit = "m" | "f";

export const KIT_RESEAUX = {
  famille: {
    titre: "Mon kit réseaux",
    quand: "Pour présenter votre activité sur vos réseaux, sans rien inventer.",
    format: "Parcours pas à pas et images",
    ouvrir: "Ouvrir le kit",
    pastille: "Mon kit",
  },
  titre: "Mon kit réseaux",
  intro:
    "Un parcours pas à pas par réseau, des images à votre nom et un descriptif identique partout. Rien n'est obligatoire : prenez ce qui vous sert.",
  retour: "Retour à Mes supports",
  reseauxTitre: "Le parcours, réseau par réseau",
  etapesBientot: "Les étapes de ce réseau arrivent bientôt.",
  etape: (n: number) => `Étape ${n}`,
  descriptifTitre: "Votre descriptif, le même partout",
  descriptifAide: "Copiez-le tel quel dans la présentation de chaque réseau.",
  lienTitre: "Le lien de votre page",
  lienAide: "À placer dans le champ « site web » ou « lien » de chaque réseau.",
  imagesTitre: "Vos images",
  imagesAide:
    "Générées à votre nom, aux couleurs de votre page. Le logo d'Axion-IA.com n'est jamais modifié.",
  pieces: {
    "banniere-bureau": { titre: "Bannière pour ordinateur", format: "PNG · 1640 × 624" },
    "banniere-mobile": { titre: "Bannière pour mobile", format: "PNG · 1080 × 608" },
    "photo-profil": { titre: "Photo de profil", format: "PNG · 800 × 800" },
  },
  telecharger: "Télécharger l'image",
  promptTitre: "Un prompt pour optimiser ma photo",
  promptAide:
    "Copiez ce texte dans l'outil d'image de votre choix, avec votre photo. Votre visage n'est jamais changé.",
  prompt:
    "Améliore cette photo de profil professionnelle : lumière douce et naturelle, fond uni et sobre, cadrage serré sur les épaules, netteté sur le regard. Ne modifie jamais mon visage : mêmes traits, même expression, même teint, même coiffure, aucun lissage de la peau. Garde un rendu réaliste, sans filtre ni effet artistique.",
  promptEtiquette: "Texte à copier",
  bientot: "Bientôt disponible. Revenez dans quelques jours.",
} as const;

/** Le descriptif commun, accordé. Aucune donnée personnelle : le nom de la personne n'y figure pas. */
export function descriptifKit(accord: AccordKit): string {
  const titre = accord === "f" ? "collaboratrice" : "collaborateur";
  return `${titre.charAt(0).toUpperCase()}${titre.slice(1)} Axion-IA.com. J'oriente les dirigeants de TPE et PME vers un diagnostic IA gratuit de 45 minutes pour voir où l'IA peut leur faire gagner du temps.`;
}

export function titreKit(accord: AccordKit): string {
  return accord === "f" ? "Collaboratrice Axion-IA.com" : "Collaborateur Axion-IA.com";
}
