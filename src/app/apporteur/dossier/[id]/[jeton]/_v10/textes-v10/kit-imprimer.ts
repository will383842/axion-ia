/**
 * Textes de « Mon kit à imprimer » (maquette `kit-imprimer.html`, validée le 29/12, écran avant le dépliant).
 * Aucun prix, aucun chiffre de fond perdu, rien d'imposé ; l'impression est aux frais de la personne.
 * « Vistaprint » n'est cité que sur cette page, sans partenariat.
 */
import type { CleKit } from "@/features/apporteurs-reseau/supports/kit-imprimer/documents";

interface Moment {
  readonly titre: string;
  readonly cles: readonly CleKit[];
  readonly phrase: string | null;
}

export const TEXTES_KIT = {
  onglet: "Kit à imprimer",
  titre: { debut: "Mon kit", accent: "à imprimer" },
  tete: {
    titre: "Cinq documents, à votre nom",
    phrase:
      "Remettez-les aux entreprises que vous rencontrez. Rien ne vous est imposé : vous choisissez.",
    telecharger: "Tout télécharger",
    dossiersTitre: "Ce que contient le téléchargement",
    dossiers:
      "Un dossier compressé. Ouvrez-le : «\u00a0imprimeur\u00a0» pour commander, «\u00a0chez-moi\u00a0» pour imprimer vous-même. Chaque document se télécharge aussi un par un, plus bas.",
    sansTelephone:
      "Votre kit porte votre numéro de téléphone, qui manque à votre dossier. Écrivez-nous pour l’ajouter.",
    ecrire: "Nous écrire",
    erreur:
      "Le dossier n’a pas pu être préparé. Réessayez dans un moment, ou prenez les documents un par un, plus bas.",
  },
  quoi: {
    titre: "À qui je donne quoi\u00a0?",
    // La liste des formations n'est pas encore au dos du flyer : aucune phrase ne la suppose.
    moments: [
      {
        titre: "Première rencontre",
        cles: ["carte", "global"],
        phrase: "Je vous présente Axion-IA.com. Gardez ce document, mon numéro est au dos.",
      },
      {
        titre: "La Journée IA l’intéresse",
        cles: ["journee-ia"],
        phrase: "Le matin, un audit de votre entreprise. L’après-midi, vos équipes sont formées.",
      },
      { titre: "Former ses équipes", cles: ["formations"], phrase: null },
      {
        titre: "Des tâches lui pèsent",
        cles: ["automatisations"],
        phrase: "Quelle tâche vous pèse le plus\u00a0? Montrez-la-moi sur cette page.",
      },
      {
        titre: "Ne sait pas par où commencer",
        cles: ["global"],
        phrase: "Regardez au dos. Quelle phrase vous ressemble\u00a0?",
      },
      {
        titre: "Un salon, un club",
        cles: ["global", "carte"],
        phrase: "Dites-moi ce qui vous pèse. On en parle cette semaine\u00a0?",
      },
    ] satisfies readonly Moment[],
  },
  combien: {
    titre: "Combien en commander\u00a0?",
    conseil: "Ce sont des conseils. L’impression est à vos frais : commencez petit.",
    kits: [
      {
        titre: "Pour essayer",
        phrase: "Le plus petit kit.",
        fond: "peche",
        lignes: [
          [100, "cartes de visite"],
          [25, "«\u00a0Toutes nos offres\u00a0»"],
        ],
      },
      {
        titre: "Pour démarrer",
        phrase: "Le kit complet.",
        fond: "jaune",
        lignes: [
          [100, "cartes de visite"],
          [50, "«\u00a0Toutes nos offres\u00a0»"],
          [25, "La Journée IA"],
          [25, "Les formations"],
          [25, "Les automatisations"],
        ],
      },
      {
        titre: "Pour un salon",
        phrase: "À distribuer sur place.",
        fond: "sable",
        lignes: [
          [250, "cartes de visite"],
          [100, "«\u00a0Toutes nos offres\u00a0»"],
          [25, "La Journée IA"],
        ],
      },
    ],
  },
  commande: {
    titre: "Je commande",
    imprimeurAvant: "Par exemple chez ",
    imprimeur: "Vistaprint",
    imprimeurApres:
      ", sans partenariat avec Axion-IA.com. Un autre imprimeur, ou celui de votre quartier, convient aussi.",
    etapes: [
      ["Téléchargez", "Le bouton «\u00a0Tout télécharger\u00a0»."],
      ["Choisissez", "Le produit et le format écrits plus bas."],
      ["Déposez", "Le PDF «\u00a0imprimeur\u00a0», sans le modifier."],
      ["Vérifiez", "Nom, téléphone et QR code entiers."],
      ["Essayez", "Un petit tirage, puis scannez le QR code."],
    ],
    options: "Les bonnes options, document par document",
    libelles: {
      produit: "Produit",
      format: "Format",
      sens: "Sens",
      papier: "Papier",
      impression: "Impression",
      fichier: "Fichier à déposer",
    },
    pdfImprimeur: "PDF pour l’imprimeur",
    pdfChezMoi: "PDF pour chez moi",
    pdfCarte: "PDF recto et verso",
  },
  chezMoi: {
    titre: "Chez moi, sans rien commander",
    phrase:
      "Prenez le PDF «\u00a0pour chez moi\u00a0». Choisissez A4, «\u00a0taille réelle\u00a0» et recto verso. Un bord blanc est normal.",
  },
} as const;
