// G9-3 : redirections 301 des images de la galerie en double (même fichier, deux fiches).
// Décision de Will (02/12/2026) : 301 vers la fiche juste, AUCUNE URL en 404, rien supprimé.
// Module PUR, sans import : compatible runtime edge (src/proxy.ts).
// Données générées depuis mapping-g9-3.tsv (53 lignes : source -> cible).

import { DESTINATION_IMAGE_RETIREE, estImageRetiree } from "./images-retirees";

export const REDIRECTIONS_DOUBLONS: Readonly<Record<string, string>> = {
  "axion-ia-accompagnement-personnalise-dirigeant-decisions-ia":
    "axion-ia-dirigeant-1to1-temps-plus-grand-atout-liberer-sablier-photo-banniere",
  "axion-ia-atelier-ia-equipe-commerciale-crm-automatisation-leads":
    "axion-ia-citation-investir-connaissance-liberte-demain-editorial",
  "axion-ia-atelier-pratique-ia-equipe-exercices-mains-dans-la-masse":
    "axion-ia-formation-ia-comprendre-creer-transformer-humaine-augmentee-banniere",
  "axion-ia-audit-ia-entretien-dirigeant-recueil-besoins-analyse":
    "axion-ia-audit-entreprise-metro-gagner-temps-reduire-couts-affiche",
  "axion-ia-audit-ia-analyse-donnees-historiques-performance-entreprise":
    "axion-ia-citation-clarte-serenite-resultats-toujours-editorial",
  "axion-ia-audit-ia-diagnostic-numerique-pme-bilan-competences":
    "axion-ia-audit-ia-avantage-competitif-decisions-resultats-banniere",
  "axion-ia-audit-ia-benchmark-secteur-positionnement-concurrentiel":
    "axion-ia-audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre",
  "axion-ia-audit-ia-diagnostic-workflow-taches-repetitives-detection":
    "axion-ia-citation-avenir-prepare-aujourd-hui-comprendre-agir-editorial",
  "axion-ia-audit-ia-feuille-de-route-implementation-phases-etapes":
    "axion-ia-audit-ia-vous-gagnez-temps-argent-zero-perte-100-gain-carre",
  "axion-ia-audit-ia-identification-risques-conformite-rgpd-ia":
    "axion-ia-audit-ia-plus-valeur-moins-perte-performances-decuplees-carre",
  "axion-ia-audit-ia-paris-pme-startups-grands-comptes-diagnostic":
    "axion-ia-paris-tour-eiffel-services-ia-carte-france-carre",
  "axion-ia-audit-ia-rapport-restitution-dirigeant-plan-action":
    "axion-ia-publicite-outdoor-ia-rapporte-concretement-productivite-affiche",
  "axion-ia-audit-ia-scoring-priorites-quick-wins-long-terme":
    "axion-ia-audit-ia-votre-avance-concurrents-benchmark-carre",
  "axion-ia-deploiement-ia-processus-metier-integration-systeme-existant":
    "axion-ia-automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre",
  "axion-ia-implementation-automatisation-workflow-entreprise-schema":
    "axion-ia-automatisation-ia-benefices-concrets-mesurables-durables-banniere",
  "axion-ia-automatisation-taches-repetitives-gain-productivite-pme":
    "axion-ia-automatisation-ia-performance-86-pourcent-gain-temps-couts-carre",
  "axion-ia-connexion-outils-crm-erp-ia-automatisation-donnees":
    "axion-ia-automatisation-ia-triangle-temps-couts-resultats-100-gagnant-carre",
  "axion-ia-bilan-coaching-dirigeant-ia-transformation-reussie-portrait":
    "axion-ia-dirigeant-1to1-15h-liberees-35-efficacite-25-productivite-infographie",
  "axion-ia-formation-ia-cas-pratiques-metiers-secteurs-specifiques":
    "axion-ia-citation-ia-ne-remplace-pas-humain-revele-potentiel-editorial",
  "axion-ia-intervention-ia-formateur-tableau-blanc-schema-pedagogique":
    "axion-ia-citation-intelligence-artificielle-valeur-impact-editorial",
  "axion-ia-coaching-1to1-ceo-vision-ia-feuille-route-individuelle":
    "axion-ia-dirigeant-1to1-ouvrir-ralentit-entreprise-12h-semaine-photo-banniere",
  "axion-ia-coaching-1to1-collaborateur-formation-ia-individuelle":
    "axion-ia-equipe-1to1-tous-profils-manager-rh-marketing-ops-photo-banniere",
  "axion-ia-conference-ia-dirigeants-pme-transformation-numerique":
    "axion-ia-formation-acculturation-ia-tpe-pme-eti-2026-photo-banniere",
  "axion-ia-consultant-ia-lyon-rhone-alpes-pme-formation-accompagnement":
    "axion-ia-lyon-formation-ia-presquile-fourviere-se-former-banniere",
  "axion-ia-consultant-ia-paris-ile-de-france-pme-transformation-digitale":
    "axion-ia-paris-consultante-tour-eiffel-performance-28-pourcent-banniere",
  "axion-ia-courbe-adoption-ia-collaborateurs-montee-competences":
    "axion-ia-graphique-ia-imperatif-performance-fosse-concurrentiel-dataviz",
  "axion-ia-courbe-productivite-avant-apres-automatisation-ia-entreprise":
    "axion-ia-graphique-performance-ia-kpi-20-60-pourcent-dataviz",
  "axion-ia-formation-1to1-dirigeant-prompt-engineering-chatgpt":
    "axion-ia-dirigeant-1to1-moins-stress-clarte-performance-photo-banniere",
  "axion-ia-seance-coaching-ia-dirigeant-objectifs-mesurables-resultats":
    "axion-ia-dirigeant-1to1-moins-subir-plus-piloter-impact-durable-photo-banniere",
  "axion-ia-session-individuelle-dirigeant-prise-en-main-outils-ia":
    "axion-ia-dirigeant-1to1-reprendre-controle-journee-avant-apres-photo-banniere",
  "axion-ia-session-individuelle-employe-maitrise-outils-ia-quotidien":
    "axion-ia-equipe-1to1-une-personne-grandir-competence-performance-photo-carre",
  "axion-ia-next-step-demarrer-projet-ia-entreprise-etapes-simples":
    "axion-ia-equipe-ia-service-humain-12-personnes-photo-groupe",
  "axion-ia-expertise-sectorielle-ia-industrie-commerce-services-france":
    "axion-ia-proposition-ia-simplifie-interventions-photo-banniere",
  "axion-ia-formation-une-journee-intelligence-artificielle-entreprises-pme":
    "axion-ia-formation-1-jour-progresser-sur-mesure-generique-carre",
  "axion-ia-formation-ia-entreprises-programme-catalogue-offre":
    "axion-ia-formation-equipe-ia-40-pourcent-productivite-100-mesure-carre",
  "axion-ia-intervention-une-journee-ia-sur-site-entreprise-equipe":
    "axion-ia-formation-ia-1-jour-reserver-session-carre",
  "axion-ia-formation-ia-certification-collaborateurs-validation-competences":
    "axion-ia-formation-ia-vous-gagnez-concretement-5-benefices-banniere",
  "axion-ia-intervention-ia-entreprise-demi-journee-mise-en-pratique-immediate":
    "axion-ia-formation-ia-moins-stress-clarte-une-journee-photo-banniere",
  "axion-ia-formation-ia-paris-equipe-entreprise-conseil-sur-mesure":
    "axion-ia-paris-ia-reussite-entreprise-sacre-coeur-banniere",
  "axion-ia-formation-prompt-engineering-equipe-pme-salle-informatique":
    "axion-ia-intervention-ia-france-toutes-regions-photo-banniere",
  "axion-ia-graphique-gain-temps-heures-economisees-semaine-ia":
    "axion-ia-graphique-adoption-ia-72-pourcent-2024-mckinsey-dataviz",
  "axion-ia-graphique-reduction-couts-operationnels-ia-12-mois":
    "axion-ia-graphique-ia-maintenant-attendre-explorer-integrer-dominer-infographie",
  "axion-ia-logo-icone-carre-sans-fond-500px-reseaux-sociaux":
    "axion-ia-icone-app-fond-creme-500px",
  "axion-ia-logo-icone-carre-sans-fond-haute-definition": "axion-ia-icone-app-fond-creme",
  "axion-ia-logo-full-transparent-toutes-couleurs-fond-versatile": "axion-ia-icone-app-transparent",
  "axion-ia-implementation-ia-paris-business-district-bureaux-entreprise":
    "axion-ia-paris-formation-ia-haussmann-se-former-comprendre-agir-banniere",
  "axion-ia-logo-blanc-transparent-500px-email-web-compact":
    "axion-ia-logo-horizontal-fond-blanc-500px",
  "axion-ia-logo-plat-full-transparent-fond-neutre-presentation":
    "axion-ia-logo-horizontal-transparent",
  "axion-ia-offre-complete-audit-formation-implementation-coaching-ia":
    "axion-ia-proposition-outdoor-formations-audit-implementations-affiche",
  "axion-ia-parcours-client-diagnostic-deploiement-suivi-ia-etapes":
    "axion-ia-proposition-booster-productivite-equipes-automatiser-affiche",
  "axion-ia-personnalisation-temps-reel-visiteurs-experience-unique-ia-banniere":
    "axion-ia-personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere",
  "axion-ia-prise-de-contact-decouverte-gratuite-30-min-visio":
    "axion-ia-proposition-temps-vers-argent-croissance-photo-banniere",
  "axion-ia-proposition-valeur-5-piliers-services-ia-pme-entreprises":
    "axion-ia-proposition-showroom-mur-services-formations-audit-photo",
};

// Renommages de slug (12 lignes, renommages-g9-3.tsv : ancien slug -> nouveau slug).
// Appliqués en base par la migration g9_3_galerie_doublons_renommages (PR-2a).
export const RENOMMAGES_SLUG: Readonly<Record<string, string>> = {
  "axion-ia-audit-ia-restitution-equipe-plan-transformation-digitale-carre":
    "axion-ia-formation-ia-1-journee-gains-mesurables-carre",
  "axion-ia-cas-concret-approvisionnements-fournisseurs-ia-zero-rupture-carre":
    "axion-ia-cas-concret-chatbot-service-client-24h-carre",
  "axion-ia-cas-concret-emails-inbox-zero-tri-automatique-priorites-ia-carre":
    "axion-ia-cas-concret-leads-reponse-4-minutes-conversion-carre",
  "axion-ia-cas-concret-recrutement-cv-tri-automatique-candidats-ia-carre":
    "axion-ia-cas-concret-tresorerie-previsionnelle-automatique-carre",
  "axion-ia-cas-concret-traitement-reclamations-clients-ia-rapid-resolution-carre":
    "axion-ia-cas-concret-saisie-commandes-unique-zero-erreur-carre",
  "axion-ia-cas-concret-veille-concurrentielle-ia-signaux-marche-carre":
    "axion-ia-cas-concret-score-sante-client-alerte-retention-carre",
  "axion-ia-cas-concret-pipeline-commercial-leads-qualifies-crm-ia-carre":
    "axion-ia-cas-concret-appel-offres-2h-au-lieu-2-semaines-carre",
  "axion-ia-cas-concret-facturation-automatique-zero-saisie-manuelle-carre":
    "axion-ia-cas-concret-emails-80-pourcent-traites-auto-carre",
  "axion-ia-cas-concret-reporting-performance-hebdomadaire-automatique-carre":
    "axion-ia-cas-concret-contenu-1-idee-5-posts-carre",
  "axion-ia-cas-concret-support-client-reponses-automatiques-ia-carre":
    "axion-ia-cas-concret-80-pourcent-flux-sans-intervention-carre",
  "axion-ia-cas-concret-onboarding-rh-collaborateur-parcours-automatise-carre":
    "axion-ia-cas-concret-rapport-hebdomadaire-automatique-carre",
  "axion-ia-cas-concret-gestion-stocks-prevision-commandes-automatiques-carre":
    "axion-ia-cas-concret-classement-automatique-documents-carre",
};

/** Carte inverse (nouveau slug -> ancien slug), construite par code : sert de filet de lecture. */
export const SLUG_HISTORIQUE: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(RENOMMAGES_SLUG).map(([ancien, nouveau]) => [nouveau, ancien]),
);

/** Slug cible (fiche juste) si `slug` est un doublon ou un ancien slug, sinon null. */
export function cibleSlugGalerie(slug: string): string | null {
  if (Object.hasOwn(REDIRECTIONS_DOUBLONS, slug)) return REDIRECTIONS_DOUBLONS[slug] ?? null;
  if (Object.hasOwn(RENOMMAGES_SLUG, slug)) return RENOMMAGES_SLUG[slug] ?? null;
  return null;
}

const RE_GALERIE = /^\/(?:fr\/)?galerie\/([^/]+)(\/telecharger)?\/?$/;

const RE_GALERIE_RETIREE = /^\/(?:fr\/galerie|en\/gallery|galerie)\/([^/]+)(?:\/telecharger)?\/?$/;

/**
 * Chemin de destination (`/fr/galerie/<cible>[/telecharger]`) si `pathname` vise un
 * doublon, sinon null. Un seul saut garanti.
 */
export function cheminRedirectionGalerie(pathname: string): string | null {
  // Image retirée (fr, en, téléchargement) : 301 vers le hub, avant toute autre règle.
  const r = RE_GALERIE_RETIREE.exec(pathname);
  if (r) {
    try {
      if (estImageRetiree(decodeURIComponent(r[1] ?? ""))) return DESTINATION_IMAGE_RETIREE;
    } catch {
      /* adresse mal encodée : pas une image retirée */
    }
  }
  const m = RE_GALERIE.exec(pathname);
  if (!m) return null;
  let slug: string;
  try {
    slug = decodeURIComponent(m[1] ?? "");
  } catch {
    return null;
  }
  const cible = cibleSlugGalerie(slug);
  if (!cible) return null;
  return `/fr/galerie/${cible}${m[2] ?? ""}`;
}
