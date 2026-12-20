import { EFFECTIF_MAX } from "@/content/formations/effectif";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

/** Prix public de la Journée IA : seul montant affiché, lu dans pricing.ts. */
export const PRIX_JOURNEE_IA = formatTierPrice(JOURNEE_IA_TIER, "fr");

export const DATE_MAJ_INTERVENTIONS_ISO = "2026-12-19";
export const DATE_MAJ_INTERVENTIONS_LISIBLE = "19 décembre 2026";

export const COMPARER = {
  titre: { avant: "Une personne, ou toute l’", accent: "équipe", apres: " ?" },
  cases: [
    { ici: true, titre: "Coaching IA", nombre: "1 personne", texte: "Sur devis" },
    {
      ici: false,
      titre: "La Journée IA",
      nombre: `Jusqu’à ${EFFECTIF_MAX}`,
      texte: PRIX_JOURNEE_IA,
      lien: { href: "/fr/journee-ia", libelle: "Voir la Journée IA" },
    },
    {
      ici: false,
      titre: "La formation",
      nombre: "Un groupe",
      texte: "Sur devis",
      lien: { href: "/fr/formations", libelle: "Voir les formations" },
    },
  ],
} as const;

export const FIN_INTERVENTION = {
  titre: { avant: "Quelle tâche allégeons-nous en ", accent: "premier", apres: " ?" },
  appui: "Un échange, en visio ou par téléphone, gratuit et sans engagement.",
} as const;
