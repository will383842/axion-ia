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
 *  - `image-coupee` : image recadrée, texte tronqué ;
 *  - `fausse-equipe` : équipe, photo ou clients inventés présentés comme réels.
 * Un slogan général (« Gagnez du temps ») ne suffit PAS.
 *
 * Retour arrière : retirer la ligne (la page redevient indexable si elle l'est
 * par ailleurs). Aucune donnée en base n'est touchée.
 * Edge-safe : littéral pur, aucun import.
 */

export type MotifMasquage =
  "promesse-garantie" | "chiffres-sans-source" | "marque-tiers" | "image-coupee" | "fausse-equipe";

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
  // — G9-11 (BILAN-235, §4.1) : 38 images supplémentaires, hors « douteux » et « modéré » —
  {
    slug: `${A}analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere`,
    motif: "image-coupee",
    detail: `bas coupé (bouton tronqué sous « En 2 minutes. ») ; « 68 pages. Les 3 clauses à risque. En 2 minutes. » [image-coupee + chiffres-sans-source]`,
  },
  {
    slug: `${A}audit-ia-votre-avance-concurrents-benchmark-carre`,
    motif: "promesse-garantie",
    detail: `« AUCUN RISQUE. QUE DES GAINS. », « PERFORMANCE MAXIMISÉE »`,
  },
  {
    slug: `${A}cas-concret-classement-automatique-documents-carre`,
    motif: "marque-tiers",
    detail: `logos Google Drive, WhatsApp, Word ; « Recherche: 23 min », « Trouvé — 3 secondes » [marque-tiers + chiffres-sans-source]`,
  },
  {
    slug: `${A}cas-concret-gestion-stocks-prevision-commandes-automatiques-carre`,
    motif: "marque-tiers",
    detail: `Ancien slug de cas-concret-classement-automatique-documents-carre (renommage G9-3)`,
  },
  {
    slug: `${A}cas-concret-veille-concurrentielle-digest-quotidien-alertes-marche-carre`,
    motif: "marque-tiers",
    detail: `847 sources, « 0 heure passée », 15 %, total incohérent (234+89+45+12+3+1 = 384), logo LinkedIn [chiffres-sans-source + marque-tiers]`,
  },
  {
    slug: `${A}crm-scoring-contacts-action-automatique-bon-moment-banniere`,
    motif: "image-coupee",
    detail: `bas de l'image tronqué (« PROCHAINE ACTION RECOMMANDÉE ») ; chiffres de maquette « 12,847 contacts »`,
  },
  {
    slug: `${A}dirigeant-1to1-15h-liberees-35-efficacite-25-productivite-infographie`,
    motif: "fausse-equipe",
    detail: `« +15H », « +35% », « -20% de coûts » sourcés « ÉTUDES INTERNES & CAS CLIENTS AXION-IA » ; « VOTRE EXPERT AXION-IA » sur une photo [chiffres-sans-source + fausse-equipe]`,
  },
  {
    slug: `${A}dispatch-interventions-carte-technicien-bon-endroit-ia-banniere`,
    motif: "image-coupee",
    detail: `cartes techniciens coupées, bandeau « JOURNAL AUTO-DISPATCH » tronqué`,
  },
  {
    slug: `${A}equipe-ia-service-humain-12-personnes-photo-groupe`,
    motif: "fausse-equipe",
    detail: `photo de 12 personnes devant le logo Axion-IA, équipe inventée présentée comme réelle`,
  },
  {
    slug: `${A}formation-ia-benefices-premier-jour-formateur-photo-carre`,
    motif: "promesse-garantie",
    detail: `« impact mesurable dès le premier jour », « transformez vos résultats dès demain »`,
  },
  {
    slug: `${A}generation-contenu-6-formats-4-minutes-brief-ia-infographie`,
    motif: "marque-tiers",
    detail: `« TEMPS TOTAL 4 min 12 sec » ; logos WordPress, LinkedIn, X, YouTube, Canva [chiffres-sans-source + marque-tiers]`,
  },
  {
    slug: `${A}gestion-factures-comptabilite-capture-extraction-validation-ia-banniere`,
    motif: "image-coupee",
    detail: `logo Axion-IA rogné (seul « .com » visible) ; faux écran « Acme Corporation », « Total Amount $2,45M » [image-coupee + chiffres-sans-source]`,
  },
  {
    slug: `${A}graphique-adoption-ia-72-pourcent-2024-mckinsey-dataviz`,
    motif: "marque-tiers",
    detail: `« McKinsey – The State of AI 2024 », PwC 2024, BCG 2023 ; série 2017-2023 et projections (« ≈ 80 % en 2025 », « ROI en 1 à 2 ans ») présentées comme réelles ; courbe incohérente avec l'étiquette 72 % [chiffres-sans-source + marque-tiers]`,
  },
  {
    slug: `${A}graphique-ia-imperatif-performance-fosse-concurrentiel-dataviz`,
    motif: "marque-tiers",
    detail: `sources McKinsey, PwC, BCG ; « 72% », « ROI rapide 1 à 2 ans » [marque-tiers + chiffres-sans-source]`,
  },
  {
    slug: `${A}hero-ville-lille-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-lyon-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-marseille-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-montpellier-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-nantes-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-nice-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-paris-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-reims-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-rennes-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-romans-sur-isere-consultant-ia-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-saint-etienne-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-saint-marcellin-consultant-ia-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-strasbourg-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-toulon-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}hero-ville-villeurbanne-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: `« 100% GAGNANT »`,
  },
  {
    slug: `${A}marches-publics-score-opportunites-dossier-prepare-ia-banniere`,
    motif: "fausse-equipe",
    detail: `« 47,000 sources », « ROI moyen 380% », « Taux de succès +43% » ; clients cités (Mairie de Lyon, CHU de Bordeaux, Région PACA) ; « Aucun appel d'offres manqué » [chiffres-sans-source + fausse-equipe]`,
  },
  {
    slug: `${A}methode-intervention-sur-mesure-objectifs-mesurables-banniere`,
    motif: "image-coupee",
    detail: `texte tronqué aux bords gauche et droit, logo coupé`,
  },
  {
    slug: `${A}personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere`,
    motif: "image-coupee",
    detail: `« TAUX CONVERSION +34% », « € 1,287,643 » ; haut et bas coupés [chiffres-sans-source + image-coupee]`,
  },
  {
    slug: `${A}photo-atelier-ia-groupe-collaborateurs-ordinateurs-ecrans`,
    motif: "marque-tiers",
    detail: `écran projeté « Découvrir Claude : l'IA d'Anthropic », logo Claude`,
  },
  {
    slug: `${A}pipeline-lead-ia-zero-intervention-humaine-7-etapes-banniere`,
    motif: "promesse-garantie",
    detail: `« Avant : 45 min/lead… Après : 0 min/lead », « Zéro intervention humaine » [chiffres-sans-source + promesse-garantie]`,
  },
  {
    slug: `${A}recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere`,
    motif: "image-coupee",
    detail: `cadre du bas tronqué ; « 8 semaines → 3 semaines », « 80 % » annoncés par le slug`,
  },
  {
    slug: `${A}tableau-bord-boucherie-zero-invendu-zero-rupture-zero-calcul-carre`,
    motif: "promesse-garantie",
    detail: `« Zéro invendu. Zéro rupture. Zéro calcul. » ; balance « BIZERBA » [promesse-garantie + marque-tiers]`,
  },
  {
    slug: `${A}tampon-validation-encre-terracotta-automatisation-documents-banniere`,
    motif: "image-coupee",
    detail: `logo coupé en haut à gauche (seul « .com » lisible)`,
  },
  {
    slug: `${A}veille-concurrentielle-847-sources-12-signaux-ia-banniere`,
    motif: "image-coupee",
    detail: `image rognée en haut et en bas ; concurrents inventés (TechNova, DataSphere…), « Levée de fonds de 15M€ » [image-coupee + chiffres-sans-source]`,
  },
  {
    slug: `${A}veille-marches-publics-47000-sources-opportunites-ia-banniere`,
    motif: "promesse-garantie",
    detail: `« 47,000 sources », « Estimation de succès 94% », « Aucun appel d'offres manqué » ; sigle BOAMP [chiffres-sans-source + promesse-garantie]`,
  },
];

const SLUGS_MASQUES: ReadonlySet<string> = new Set(IMAGES_MASQUEES.map((i) => i.slug));

/** Vrai si la fiche (slug FR) est cachée de Google et des IA. */
export function imageEstMasquee(slug: string | null | undefined): boolean {
  return slug != null && SLUGS_MASQUES.has(slug);
}
