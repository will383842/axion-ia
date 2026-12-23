import type { FicheTextes } from "../types";
import { APPEL_DIAGNOSTIC } from "./commun";

/**
 * S07 « Mettre l'IA au travail » : les textes de la MAQUETTE validée par Will
 * (`docs/maquettes-reference/fiches/S07-mise-en-place.html`), mot pour mot. Aucun montant : tout est sur devis.
 * Aucune durée. La page est dessinée sur mesure (`rendu/s07-mise-en-place.tsx`), qui lit aussi les trois
 * constantes ci-dessous (cachet, formats de mission, étapes) : `FicheTextes` ne les exprime pas.
 */

/** Le cachet rond du hero : « Pilote » en grand, « d’abord » en dessous. */
export const CACHET_S07 = { grand: "Pilote", petit: "d’abord" } as const;

/** Titre de la bande des six tuiles : le mot en italique est l'accent. */
export const TITRE_TUILES_S07 = { avant: "Ce que nous ", accent: "mettons en place" } as const;

/** « Quatre formats de mission » : le format, puis ce qu'il couvre. */
export const TITRE_FORMATS_S07 = {
  avant: "Quatre ",
  accent: "formats",
  apres: " de mission",
} as const;
export const FORMATS_S07: readonly { format: string; texte: string }[] = [
  { format: "Pilote IA", texte: "Un cas d’usage prioritaire" },
  { format: "PME", texte: "Plusieurs cas, équipes formées" },
  { format: "Plusieurs services", texte: "Déploiement transverse" },
  { format: "Grand programme", texte: "Programme annuel" },
];

/** « Comment ça se passe » : trois étapes numérotées. */
export const TITRE_ETAPES_S07 = { avant: "Comment ", accent: "ça se passe" } as const;
export const ETAPES_S07: readonly string[] = [
  "Nous choisissons un cas d’usage prioritaire avec vous.",
  "Nous réalisons un pilote, que vous testez en conditions réelles.",
  "Nous étendons ce qui fonctionne, puis nous en assurons la maintenance.",
];

/** La pastille sous les étapes. */
export const PASTILLE_S07 = "Sur devis";

export function ficheMiseEnPlace(): FicheTextes {
  return {
    cle: "mise-en-place",
    titreDocument: "Mise en place · Axion-IA.com",
    carteStyle: "tuiles",
    contactCompact: true,
    hero: {
      avant: "Mettre l’IA ",
      accent: "au travail",
      apres: "",
      chapo: "Un pilote d’abord, pour essayer avant de généraliser.",
      pastilles: [],
      arche: "",
    },
    avant: [],
    cartes: [
      {
        numero: "A",
        titre: "Assistants et agents",
        texte: "Des assistants qui prennent en charge des tâches répétitives.",
      },
      {
        numero: "B",
        titre: "Chatbot",
        texte: "Un assistant sur votre site, jour et nuit, sans refaire le site.",
      },
      {
        numero: "C",
        titre: "CRM et ERP",
        texte: "L’IA reliée aux outils que vous utilisez déjà.",
      },
      {
        numero: "D",
        titre: "Documents",
        texte: "Lecture, tri et rédaction de vos documents courants.",
      },
      {
        numero: "E",
        titre: "Intégrations",
        texte: "Vos logiciels reliés entre eux, sans ressaisie.",
      },
      {
        numero: "F",
        titre: "Sans code",
        texte: "Des automatisations simples, sans développement lourd.",
      },
    ],
    apres: [],
    appel: APPEL_DIAGNOSTIC,
    bonus:
      "Sites vitrines et boutiques en ligne (Shopify, WooCommerce, PrestaShop, WordPress, Magento ou autre). Hébergement en Union européenne, conforme RGPD ; vos contenus ne servent pas à entraîner de modèle tiers.",
  };
}
