/**
 * Images de la galerie CACHÉES de Google et des IA (décision du propriétaire,
 * G9-10e) : page toujours en 200, mais `noindex`, hors du plan du site d'images
 * et hors de llms.txt. Lue par `isGalleryPageIndexable` (indexabilite.ts), donc
 * par le meta robots de la page, les deux plans du site d'images et llms.txt.
 *
 * Seuls les défauts GRAVES entrent ici, chacun relevé en OUVRANT l'image :
 *  - `promesse-garantie` : retour/gain « garanti », « assuré », « 100 % gagnant »,
 *    « zéro risque », « zéro erreur » gravés dans l'image ;
 *  - `chiffres-sans-source` : pourcentage ou résultat chiffré présenté comme réel,
 *    sans source ;
 *  - `marque-tiers` : marque ou couverture d'un tiers ;
 *  - `image-coupee` : image recadrée, texte tronqué.
 * Un slogan général (« Gagnez du temps ») ne suffit PAS.
 *
 * Retour arrière : retirer la ligne (la page redevient indexable si elle l'est
 * par ailleurs). Aucune donnée en base n'est touchée.
 * Edge-safe : littéral pur, aucun import.
 */

export type MotifMasquage =
  "promesse-garantie" | "chiffres-sans-source" | "marque-tiers" | "image-coupee";

export interface ImageMasquee {
  slug: string;
  motif: MotifMasquage;
  detail: string;
}

const A = "axion-ia-";

export const IMAGES_MASQUEES: ReadonlyArray<ImageMasquee> = [
  // — Promesses de garantie / résultat assuré —
  {
    slug: `${A}audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre`,
    motif: "promesse-garantie",
    detail: "« Retour sur investissement garanti », « Vous ne pouvez que gagner »",
  },
  {
    slug: `${A}audit-ia-plus-valeur-moins-perte-performances-decuplees-carre`,
    motif: "promesse-garantie",
    detail: "« Rentabilité assurée », « 100 % gagnant », « Zéro risque, que des gains »",
  },
  {
    slug: `${A}audit-ia-vous-gagnez-temps-argent-zero-perte-100-gain-carre`,
    motif: "promesse-garantie",
    detail: "« Un ROI garanti », « Zéro perte. 100 % gain »",
  },
  {
    slug: `${A}audit-entreprise-metro-gagner-temps-reduire-couts-affiche`,
    motif: "promesse-garantie",
    detail: "« Gains mesurables assurés »",
  },
  {
    slug: `${A}automatisation-ia-triangle-temps-couts-resultats-100-gagnant-carre`,
    motif: "promesse-garantie",
    detail: "« 100 % gagnant »",
  },
  {
    slug: `${A}hero-ville-bordeaux-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: "« 100 % gagnant »",
  },
  {
    slug: `${A}hero-ville-cannes-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: "« 100 % gagnant »",
  },
  {
    slug: `${A}hero-ville-grenoble-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: "« 100 % gagnant »",
  },
  {
    slug: `${A}hero-ville-le-havre-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: "« 100 % gagnant »",
  },
  {
    slug: `${A}gestion-stocks-boucherie-zero-rupture-zero-surstock-ia-carre`,
    motif: "promesse-garantie",
    detail: "« Aucune rupture », « Ni rupture ni surstock », « qualité garantie »",
  },
  {
    slug: `${A}cas-concret-saisie-commandes-unique-zero-erreur-carre`,
    motif: "promesse-garantie",
    detail: "« Risque erreur : zéro », « Zéro erreur » (ancien slug : traitement-reclamations)",
  },
  {
    slug: `${A}cas-concret-traitement-reclamations-clients-ia-rapid-resolution-carre`,
    motif: "promesse-garantie",
    detail: "Ancien slug de saisie-commandes-unique-zero-erreur (renommage G9-3)",
  },

  // — Pourcentages / résultats chiffrés présentés comme réels, sans source —
  {
    slug: `${A}automatisation-ia-performance-86-pourcent-gain-temps-couts-carre`,
    motif: "chiffres-sans-source",
    detail: "« Performance +86 % »",
  },
  {
    slug: `${A}automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre`,
    motif: "chiffres-sans-source",
    detail: "« +45 % », « +32 % », « 98 % » sur l'écran",
  },
  {
    slug: `${A}gain-productivite-45-pourcent-bureau-implementation-ia-banniere`,
    motif: "chiffres-sans-source",
    detail: "« Gain de productivité +45 % »",
  },
  {
    slug: `${A}graphique-performance-ia-kpi-20-60-pourcent-dataviz`,
    motif: "chiffres-sans-source",
    detail: "Barres « +20 % à +60 % » sans aucune source",
  },
  {
    slug: `${A}formation-equipe-ia-40-pourcent-productivite-100-mesure-carre`,
    motif: "chiffres-sans-source",
    detail: "« +40 % productivité », « 2 j délai moyen »",
  },
  {
    slug: `${A}equipe-experts-ia-accompagnement-360-transformation-digitale-carre`,
    motif: "chiffres-sans-source",
    detail: "« +45 % » de gain de productivité, « plus de profits »",
  },
  {
    slug: `${A}crm-boutique-12-clients-absents-34-pourcent-retour-relance-carre`,
    motif: "chiffres-sans-source",
    detail: "« 34 % des clients relancés sont revenus »",
  },
  {
    slug: `${A}cas-concret-leads-reponse-4-minutes-conversion-carre`,
    motif: "chiffres-sans-source",
    detail:
      "Conversion « 12 % vs 34 % » attribuée à Axion-IA (ancien slug : emails-inbox-zero-tri-automatique-priorites-ia)",
  },
  {
    slug: `${A}cas-concret-emails-inbox-zero-tri-automatique-priorites-ia-carre`,
    motif: "chiffres-sans-source",
    detail: "Ancien slug de leads-reponse-4-minutes-conversion (renommage G9-3)",
  },
  {
    slug: `${A}cas-concret-appel-offres-2h-au-lieu-2-semaines-carre`,
    motif: "chiffres-sans-source",
    detail: "Chiffres inventés (47 000 sources, score 91, budget 85 000 €), « Vous gagnez »",
  },
  {
    slug: `${A}cas-concret-pipeline-commercial-leads-qualifies-crm-ia-carre`,
    motif: "chiffres-sans-source",
    detail: "Ancien slug de appel-offres-2h-au-lieu-2-semaines (renommage G9-3)",
  },
  {
    slug: `${A}cas-concret-contenu-1-idee-5-posts-carre`,
    motif: "chiffres-sans-source",
    detail: "« 73 % des décideurs préfèrent… » sans source",
  },
  {
    slug: `${A}cas-concret-reporting-performance-hebdomadaire-automatique-carre`,
    motif: "chiffres-sans-source",
    detail: "Ancien slug de contenu-1-idee-5-posts (renommage G9-3)",
  },
  {
    slug: `${A}cas-concret-emails-80-pourcent-traites-auto-carre`,
    motif: "chiffres-sans-source",
    detail: "« 80 % traités auto », « 2 h récupérées/jour », « 0 question sans réponse »",
  },
  {
    slug: `${A}cas-concret-facturation-automatique-zero-saisie-manuelle-carre`,
    motif: "chiffres-sans-source",
    detail: "Ancien slug de emails-80-pourcent-traites-auto (renommage G9-3)",
  },
  {
    slug: `${A}cas-concret-chatbot-service-client-24h-carre`,
    motif: "chiffres-sans-source",
    detail: "« 80 % résolus », « 0 demande perdue »",
  },
  {
    slug: `${A}cas-concret-approvisionnements-fournisseurs-ia-zero-rupture-carre`,
    motif: "chiffres-sans-source",
    detail: "Ancien slug de chatbot-service-client-24h (renommage G9-3)",
  },

  // — Marque ou couverture d'un tiers —
  {
    slug: `${A}boite-mail-liberte-automatisation-emails-ia-affiche`,
    motif: "marque-tiers",
    detail: "Maquette de couverture du magazine « TIME »",
  },

  // — Image coupée ou illisible —
  {
    slug: `${A}audit-ia-analyse-processus-entreprise-consultant-banniere`,
    motif: "image-coupee",
    detail: "Titre et textes tronqués à gauche et à droite",
  },
  {
    slug: `${A}catalogue-services-ia-b2b-consulting-formation-france-banniere`,
    motif: "image-coupee",
    detail: "Titre et cartes tronqués à gauche et à droite",
  },
  {
    slug: `${A}audit-ia-evaluation-maturite-digitale-entreprise-banniere`,
    motif: "image-coupee",
    detail: "Titre et cartes tronqués à gauche et à droite",
  },
  {
    slug: `${A}architecture-groupe-international-consolidation-financiere-rh-banniere`,
    motif: "image-coupee",
    detail: "Coupée en haut et en bas, texte illisible, chiffres d'effectifs fictifs",
  },
];

const SLUGS_MASQUES: ReadonlySet<string> = new Set(IMAGES_MASQUEES.map((i) => i.slug));

/** Vrai si la fiche (slug FR) est cachée de Google et des IA. */
export function imageEstMasquee(slug: string | null | undefined): boolean {
  return slug != null && SLUGS_MASQUES.has(slug);
}
