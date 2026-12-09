import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

import type { FicheTextes } from "../types";
import { APPEL_DIAGNOSTIC } from "./commun";

/**
 * S06 : les textes de `TEXTES-CLIENTS-CLARTE.md` § S06. L'audit est sur devis (aucun montant) ; le seul prix
 * cité est celui de la Journée IA, par `formatTierPrice`.
 */
export function ficheAudit(): FicheTextes {
  return {
    cle: "audit",
    titreDocument: "L’audit IA · Axion-IA.com",
    carteStyle: "etapes",
    hero: {
      surtitre: "L’audit IA d’Axion-IA.com",
      avant: "Savoir où l’IA vous rapporte, ",
      accent: "avant d’acheter quoi que ce soit",
      apres: "",
      chapo:
        "Nous regardons comment vos équipes travaillent et nous repérons les tâches que l’IA peut faire à leur place, avec le gain en heures et en euros. Exemple : au service comptable, la saisie des factures fournisseurs.",
      pastilles: ["Sur devis", "Rapport chiffré", "Partout en France"],
      arche: "IA",
    },
    cartes: [
      {
        numero: "1",
        etiquette: "Petite entreprise",
        titre: "Audit sur place, 1 journée",
        texte: "Toute l’entreprise passée en revue, dans vos locaux.",
      },
      {
        numero: "2",
        etiquette: "Un service",
        titre: "Audit d’un service",
        texte:
          "Un service ou un sujet précis : à distance, sur place et en visio, ou en profondeur quand plusieurs équipes sont concernées.",
      },
      {
        numero: "3",
        etiquette: "Toute l’entreprise",
        titre: "Audit complet",
        texte:
          "PME de 20 à 250 salariés : 2 à 4 services majeurs. ETI et grands groupes : une ou deux branches, un ou deux sites, et les règles d’usage de l’IA. De 2 à 6 semaines selon le périmètre.",
      },
    ],
    avant: [],
    apres: [
      {
        type: "mise-en-avant",
        grand: "Rapport",
        sous: "présenté de vive voix",
        titre: "Ce que vous obtenez : ",
        accent: "la carte de vos tâches et le plan d’action",
        texte:
          "La carte de vos tâches, les gains chiffrés de chaque usage prioritaire, et le plan pour les mettre en œuvre.",
      },
      {
        type: "mise-en-avant",
        grand: "1 jour",
        sous: formatTierPrice(JOURNEE_IA_TIER),
        titre: "Pour commencer en une journée : ",
        accent: "la Journée IA",
        texte: "Audit le matin et formation l’après-midi. Audit complet sur devis.",
      },
    ],
    appel: APPEL_DIAGNOSTIC,
    mise: {
      gauche: "Nous vous proposons l’audit adapté à votre taille, sur devis.",
      droite: "Sur devis",
    },
  };
}
