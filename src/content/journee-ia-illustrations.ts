import { altSecteur } from "@/content/secteurs/alt-secteurs";

/**
 * Illustrations « Exemples types, par secteur » de /journee-ia — source commune de la page
 * (alt) et du manifeste d'images du sitemap (`lib/seo/page-images.ts`). Un test garde
 * l'égalité avec `app/[locale]/journee-ia/contenu.ts`.
 */
export const ILLUSTRATIONS_JOURNEE_IA: ReadonlyArray<{ secteur: string; image: string }> = [
  { secteur: "BTP et artisans", image: "btp_immobilier" },
  { secteur: "Commerce", image: "commerce_retail" },
  { secteur: "Santé et cabinets", image: "sante_medecine" },
  { secteur: "Industrie et bureaux d’études", image: "industrie_logistique" },
  { secteur: "Services et conseil", image: "comptabilite_finance" },
];

/** Alt = ce que montre la photo du secteur (V8) ; repli sur le libellé si le secteur est inconnu. */
export const altIllustrationSecteur = (secteur: string): string => {
  const entree = ILLUSTRATIONS_JOURNEE_IA.find((e) => e.secteur === secteur);
  return entree ? altSecteur(entree.image) : `Illustration du secteur « ${secteur} »`;
};
