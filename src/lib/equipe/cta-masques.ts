/**
 * Sur la page d'un collaborateur actif, tout contact va au collaborateur : les boutons et liens de contact
 * d'Axion-IA.com de l'en-tête et du pied sont masqués (CSS, aucun JS). Chaque repère `data-cta` existe dans
 * les en-têtes et pieds du site (garde : tests/unit/ci/entete-cta-attrapes-par-la-fiche.spec.ts).
 */
export const CTA_MASQUES_PAGE_APPORTEUR = [
  "header-primary",
  "header-primary-compact",
  "header-mobile-primary",
  "header-secondary",
  "header-mobile-secondary",
  "header-megamenu-appel",
  "footer-primary",
  "footer-secondary",
  "footer-contact",
  "footer-appel",
  "footer-email",
] as const;
