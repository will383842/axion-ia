import type { FicheTextes } from "../types";
import { APPEL_DIAGNOSTIC } from "./commun";

/**
 * S07 « Mettre l'IA au travail » : les textes de `TEXTES-CLIENTS-CLARTE.md` § S07, fusionnés le 11/12/2026 avec
 * l'ancienne fiche S09 (sites web augmentés par l'IA) : une seule fiche pour l'installation, sans doublon. Aucun
 * montant : tout est sur devis. Aucune durée (le catalogue n'en donne pas pour le pilote). Vocabulaire retiré :
 * agents, CRM et ERP, intégrations, sans code, cas d’usage, déploiement transverse, grand programme.
 */
export function ficheMiseEnPlace(): FicheTextes {
  return {
    cle: "mise-en-place",
    titreDocument: "Mise en place · Axion-IA.com",
    carteStyle: "tuiles",
    hero: {
      avant: "Les tâches répétitives, ",
      accent: "faites par l’IA",
      apres: "",
      chapo: "Axion-IA.com installe l’IA dans vos outils, et l’essaie d’abord sur un cas.",
      pastilles: [],
      arche: "IA",
      hauteur: 60,
    },
    avant: [
      {
        type: "note",
        largeur: 136, // l'arche du bandeau descend sous le bas du bandeau, à droite
        texte:
          "Nous installons l’outil d’IA dans votre entreprise, relié à vos logiciels. Exemple : un assistant qui lit les bons de commande reçus par e-mail et les saisit dans votre logiciel.",
      },
    ],
    cartes: [
      {
        numero: "1",
        titre: "Assistants",
        texte: "Ils font à votre place une tâche qui revient chaque jour.",
      },
      {
        numero: "2",
        titre: "Un assistant sur votre site",
        texte:
          "Il répond à vos clients jour et nuit, à partir de vos pages et de vos documents. Sans refaire le site.",
      },
      {
        numero: "3",
        titre: "Vos logiciels de gestion et de suivi clients",
        texte: "L’IA branchée sur ceux que vous avez déjà.",
      },
      {
        numero: "4",
        titre: "Documents",
        texte: "Lire, trier et rédiger vos documents courants.",
      },
      {
        numero: "5",
        titre: "Logiciels reliés",
        texte: "Une information saisie une fois passe partout.",
      },
      {
        numero: "6",
        titre: "Automatisations simples",
        texte: "Sans gros développement.",
      },
    ],
    apres: [
      {
        type: "note",
        titre: "D’abord un essai. ",
        texte:
          "Nous choisissons avec vous la tâche qui rapporte le plus et nous l’installons. Vos équipes l’essaient en conditions réelles.",
      },
      {
        type: "note",
        titre: "Puis on étend ce qui marche. ",
        texte:
          "Plusieurs tâches et formation de vos équipes (PME), déploiement dans toute l’entreprise (ETI), programme annuel (grands groupes).",
      },
      {
        type: "note",
        titre: "Et on l’entretient. ",
        texte: "Contrat de maintenance possible, sur devis.",
      },
      {
        type: "note",
        texte:
          "Des outils qui tournent dans vos logiciels, essayés sur un vrai cas avant d’être étendus.",
        pastille: "Sur devis",
      },
      {
        type: "note",
        texte:
          "Vous ne savez pas par où commencer : la Journée IA repère vos 3 à 5 meilleures tâches. Son prix est déduit d’un devis de mise en place signé ensuite, sous conditions (voir la fiche Journée IA).",
      },
    ],
    appel: APPEL_DIAGNOSTIC,
    bonus:
      "Sites vitrines et boutiques en ligne (Shopify, WooCommerce, PrestaShop, WordPress, Magento ou autre). Hébergement en Union européenne, conforme RGPD ; vos contenus ne servent pas à entraîner de modèle tiers.",
  };
}
