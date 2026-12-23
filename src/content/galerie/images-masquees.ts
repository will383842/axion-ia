/**
 * Images de la galerie CACHÉES de Google et des IA (décision du propriétaire,
 * G9-10e) : page toujours en 200, mais `noindex`, hors du plan du site d'images
 * et hors de llms.txt. Lue par `isGalleryPageIndexable` (indexabilite.ts), donc
 * par le meta robots de la page, les deux plans du site d'images et llms.txt.
 *
 * Seuls les défauts GRAVES entrent ici, chacun relevé en OUVRANT l'image :
 *  - `promesse-garantie` : retour/gain « garanti », « assuré », « 100 % gagnant »,
 *    « zéro risque », « zéro erreur » gravés dans l'image ;
 *  - `marque-tiers` : marque ou couverture d'un tiers ;
 *  - `image-coupee` : image recadrée, texte tronqué ;
 *  - `fausse-equipe` : équipe, photo ou clients inventés présentés comme réels ;
 *  - `hors-charte` (lot 1b du système d'images) : prix ou montant en euros lisible dans
 *    l'image, logo de société tierce, mention « apporteur » ou « indépendant ». Inventaire
 *    et limites de la vérification : `docs/images/inventaire-hors-charte.csv`.
 *  - `chiffres-sans-source` : pourcentage qui mesure un effet de l'IA ou du service (gain,
 *    baisse, part automatisée), sans source, même dessiné dans un écran (décision du
 *    propriétaire du 23/12/2026, qui remplace « les images chiffrées restent indexées »).
 * Un slogan général (« Gagnez du temps ») ne suffit PAS. Les gains de temps sans pourcentage
 * ne sont pas visés, ni les pourcentages qui décrivent une entreprise fictive dans un écran
 * d'exemple (marge, répartition, avancement).
 *
 * La fiche `recrutement-ia-8-semaines-…-80-pourcent-…` est cachée depuis que le fichier montre le
 * visuel entier (#4555) : son « 80 % » y est désormais lisible.
 *
 * 23 images remises en ligne le 22/12/2026 par décision du propriétaire ; trois d'entre elles
 * (personnalisation « 2847 visiteurs », veille des marchés publics, recrutement « 80 % ») sont
 * recachées le 23/12.
 *
 * Retour arrière : retirer la ligne (la page redevient indexable si elle l'est
 * par ailleurs). Aucune donnée en base n'est touchée.
 * Edge-safe : littéral pur, aucun import.
 */

export type MotifMasquage =
  | "promesse-garantie"
  | "marque-tiers"
  | "image-coupee"
  | "fausse-equipe"
  | "hors-charte"
  | "chiffres-sans-source";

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
  // Grenoble : entrée retirée le 2026-12-03. Image ouverte et relue : ses seuls textes sont
  // « Gagnez du temps », « Réduisez vos coûts », « Maximisez vos résultats » et « Moins de
  // complexité, plus de performance » (slogans, ni garantie ni « 100 % gagnant »). La fiche
  // galerie de Grenoble redevient indexable ; le hub /galerie garde son exclusion.
  {
    slug: `${A}hero-ville-le-havre-consultant-ia-formation-pme`,
    motif: "promesse-garantie",
    detail: "« 100 % gagnant »",
  },
  {
    slug: `${A}cas-concret-saisie-commandes-unique-zero-erreur-carre`,
    motif: "promesse-garantie",
    detail: "« Risque erreur : zéro », « Zéro erreur » (ancien slug : traitement-reclamations)",
  },

  {
    slug: `${A}cas-concret-contenu-1-idee-5-posts-carre`,
    motif: "marque-tiers",
    detail:
      "Logos LinkedIn, X, Facebook, Instagram, TikTok (marques de tiers) ; « 73 % des décideurs… » sans source",
  },
  {
    slug: `${A}cas-concret-chatbot-service-client-24h-carre`,
    motif: "marque-tiers",
    detail: "Logo Telegram (marque de tiers) sur l'alerte « Intervention requise »",
  },

  // — Marque ou couverture d'un tiers —
  {
    slug: `${A}boite-mail-liberte-automatisation-emails-ia-affiche`,
    motif: "marque-tiers",
    detail: "Maquette de couverture du magazine « TIME »",
  },

  // — Image coupée ou illisible —
  {
    slug: `${A}catalogue-services-ia-b2b-consulting-formation-france-banniere`,
    motif: "image-coupee",
    detail: "Titre et cartes tronqués à gauche et à droite",
  },
  // — G9-11 (BILAN-235, §4.1) : 38 images supplémentaires, hors « douteux » et « modéré » —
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
    slug: `${A}cas-concret-veille-concurrentielle-digest-quotidien-alertes-marche-carre`,
    motif: "marque-tiers",
    detail: `847 sources, « 0 heure passée », 15 %, total incohérent (234+89+45+12+3+1 = 384), logo LinkedIn [chiffres-sans-source + marque-tiers]`,
  },
  {
    slug: `${A}dirigeant-1to1-15h-liberees-35-efficacite-25-productivite-infographie`,
    motif: "fausse-equipe",
    detail: `« +15H », « +35% », « -20% de coûts » sourcés « ÉTUDES INTERNES & CAS CLIENTS AXION-IA » ; « VOTRE EXPERT AXION-IA » sur une photo [chiffres-sans-source + fausse-equipe]`,
  },
  {
    slug: `${A}equipe-ia-service-humain-12-personnes-photo-groupe`,
    motif: "fausse-equipe",
    detail: `photo de 12 personnes devant le logo Axion-IA.com, équipe inventée présentée comme réelle`,
  },
  {
    slug: `${A}formation-ia-benefices-premier-jour-formateur-photo-carre`,
    motif: "promesse-garantie",
    detail: `« impact mesurable dès le premier jour », « transformez vos résultats dès demain »`,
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
    slug: `${A}photo-atelier-ia-groupe-collaborateurs-ordinateurs-ecrans`,
    motif: "marque-tiers",
    detail: `écran projeté « Découvrir Claude : l'IA d'Anthropic », logo Claude`,
  },
  // — Pourcentage sans source (décision du 23/12/2026, inventaire IMAGES-120) —
  {
    slug: `${A}automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre`,
    motif: "chiffres-sans-source",
    detail: `« Gain de temps +45% », « Économies +32% », « Précision 98% »`,
  },
  {
    slug: `${A}automatisation-ia-performance-86-pourcent-gain-temps-couts-carre`,
    motif: "chiffres-sans-source",
    detail: `« Performance +86% »`,
  },
  {
    slug: `${A}cas-concret-leads-reponse-4-minutes-conversion-carre`,
    motif: "chiffres-sans-source",
    detail: `« Conversion 12% » (sans IA) contre « Conversion 34% » (avec Axion-IA)`,
  },
  {
    slug: `${A}cas-concret-emails-inbox-zero-tri-automatique-priorites-ia-carre`,
    motif: "chiffres-sans-source",
    detail: `ancien nom de cas-concret-leads-reponse-4-minutes-conversion-carre`,
  },
  {
    slug: `${A}cas-concret-emails-80-pourcent-traites-auto-carre`,
    motif: "chiffres-sans-source",
    detail: `« 80% répondus automatiquement », « 20% pour vous », « 80% traités auto »`,
  },
  {
    slug: `${A}cas-concret-facturation-automatique-zero-saisie-manuelle-carre`,
    motif: "chiffres-sans-source",
    detail: `ancien nom de cas-concret-emails-80-pourcent-traites-auto-carre`,
  },
  {
    slug: `${A}cas-concret-impayes-relance-clients-automatique-argent-recupere-carre`,
    motif: "chiffres-sans-source",
    detail: `« Après : délai paiement -40% »`,
  },
  {
    slug: `${A}cas-concret-appel-offres-2h-au-lieu-2-semaines-carre`,
    motif: "chiffres-sans-source",
    detail: `« 80% fait automatiquement », « Mémoire technique rédigée 80% »`,
  },
  {
    slug: `${A}cas-concret-pipeline-commercial-leads-qualifies-crm-ia-carre`,
    motif: "chiffres-sans-source",
    detail: `ancien nom de cas-concret-appel-offres-2h-au-lieu-2-semaines-carre`,
  },
  {
    slug: `${A}cas-concret-80-pourcent-flux-sans-intervention-carre`,
    motif: "chiffres-sans-source",
    detail: `« Vous — 20% », « Auto — 80% »`,
  },
  {
    slug: `${A}cas-concret-support-client-reponses-automatiques-ia-carre`,
    motif: "chiffres-sans-source",
    detail: `ancien nom de cas-concret-80-pourcent-flux-sans-intervention-carre`,
  },
  {
    slug: `${A}crm-boutique-12-clients-absents-34-pourcent-retour-relance-carre`,
    motif: "chiffres-sans-source",
    detail: `« Taux retour : 34% des clients relancés sont revenus »`,
  },
  {
    slug: `${A}dirigeant-1to1-ouvrir-ralentit-entreprise-12h-semaine-photo-banniere`,
    motif: "chiffres-sans-source",
    detail: `« Tâches automatisées 87% », « Erreurs réduites -92% »`,
  },
  {
    slug: `${A}equipe-experts-ia-accompagnement-360-transformation-digitale-carre`,
    motif: "chiffres-sans-source",
    detail: `« Gain de productivité +45% » (écran)`,
  },
  {
    slug: `${A}formation-equipe-ia-40-pourcent-productivite-100-mesure-carre`,
    motif: "chiffres-sans-source",
    detail: `« +40% productivité », « 100% sur mesure »`,
  },
  {
    slug: `${A}gain-productivite-45-pourcent-bureau-implementation-ia-banniere`,
    motif: "chiffres-sans-source",
    detail: `« Gain de productivité +45% »`,
  },
  {
    slug: `${A}graphique-performance-ia-kpi-20-60-pourcent-dataviz`,
    motif: "chiffres-sans-source",
    detail: `« +20% », « +25% », « +30% », « +40% », « +50% », « +60% » (gains annoncés)`,
  },
  {
    slug: `${A}onboarding-rh-j-5-j90-90-pourcent-automatise-collaborateur-banniere`,
    motif: "chiffres-sans-source",
    detail: `« 90% automatisé. » (légende « 100% automatisé »)`,
  },
  {
    slug: `${A}paris-consultante-tour-eiffel-performance-28-pourcent-banniere`,
    motif: "chiffres-sans-source",
    detail: `« Performance commerciale +28% », « Temps d'intervention -35% »`,
  },
  {
    slug: `${A}paris-ia-reussite-entreprise-sacre-coeur-banniere`,
    motif: "chiffres-sans-source",
    detail: `« +27% de conversion », « -30% de coût d'acquisition », « +35% de satisfaction client », « -40% de temps de traitement »`,
  },
  {
    slug: `${A}personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere`,
    motif: "chiffres-sans-source",
    detail: `« Taux conversion +34% », « Panier moyen +28% », « Taux rebond -41% », « +23% vs hier »`,
  },
  {
    slug: `${A}photo-celebration-formation-ia-reussie-equipe-satisfaite`,
    motif: "chiffres-sans-source",
    detail: `« -65% de temps de traitement », « +40% de demandes résolues », « +25% de satisfaction client » (écran projeté)`,
  },
  {
    slug: `${A}photo-formateur-ia-presentation-tableau-equipe-entreprise`,
    motif: "chiffres-sans-source",
    detail: `« Gain de temps : jusqu'à 80% » (écran projeté)`,
  },
  {
    slug: `${A}proposition-globe-4-services-formations-audit-implementations-carre`,
    motif: "chiffres-sans-source",
    detail: `« Gain de productivité +45% » (écran)`,
  },
  {
    slug: `${A}recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere`,
    motif: "chiffres-sans-source",
    detail: `« 80% des tâches automatisées »`,
  },
  // — Vrais acheteurs publics cités dans un écran inventé (même décision) —
  {
    slug: `${A}veille-marches-publics-47000-sources-opportunites-ia-banniere`,
    motif: "fausse-equipe",
    detail: `acheteurs publics réels cités (Mairie de Lyon, Centre Hospitalier de Bordeaux, Région PACA), « Estimation de succès 94% », « Aucun appel d'offres manqué » [fausse-equipe + chiffres-sans-source]`,
  },
];

const SLUGS_MASQUES: ReadonlySet<string> = new Set(IMAGES_MASQUEES.map((i) => i.slug));

/** Vrai si la fiche (slug FR) est cachée de Google et des IA. */
export function imageEstMasquee(slug: string | null | undefined): boolean {
  return slug != null && SLUGS_MASQUES.has(slug);
}
