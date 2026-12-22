/**
 * Seed image bank — 133 ImageAssets (CommonJS, node pur, zéro tsx).
 * Usage dans le container prod :
 *   node /tmp/seed-images.cjs
 * Idempotent (upsert par slug).
 */
"use strict";

// Le client Prisma n'est chargé qu'à l'exécution (`main`) : le module peut ainsi
// être importé par les tests Vitest, sans conteneur ni base.

// ─── GEO-093 — ne jamais déclarer une miniature qui n'existe pas ─────────────
//
// Mesuré le 2026-08-16 : sur les 133 images seedées, **72 n'ont pas de fichier
// `-thumb.webp`**. Le seed écrivait pourtant `thumbnailPath` pour toutes → 72
// URLs de miniature en 404, servies aux visiteurs et aux crawlers.
//
// 🔑 Déclarer une URL morte est PIRE que ne rien déclarer : la colonne est
// nullable, et tous les consommateurs savent retomber sur `filePath` — qui,
// lui, existe pour les 133 (vérifié). Un `null` honnête affiche l'image ; un
// chemin qui ment affiche un trou.
//
// Les AVIF, elles, sont présentes pour les 133 : pas de garde nécessaire.
const fs = require("node:fs");
const path = require("node:path");

/** Racine des fichiers publics dans le conteneur (Next standalone). */
const RACINE_PUBLIC = process.env.SEED_PUBLIC_DIR || "/app/public";

/**
 * Rend le chemin relatif si le fichier existe, `null` sinon.
 *
 * Fail-soft : si la racine est introuvable (exécution hors conteneur), on
 * conserve le chemin plutôt que de tout passer à `null` — mieux vaut l'état
 * actuel qu'une régression massive due à un environnement inattendu.
 */
function cheminSiPresent(relatif) {
  try {
    if (!fs.existsSync(RACINE_PUBLIC)) return relatif;
    return fs.existsSync(path.join(RACINE_PUBLIC, relatif)) ? relatif : null;
  } catch {
    return relatif;
  }
}

const DIMENSIONS = {
  banniere: { width: 1920, height: 1080, orientation: "landscape", aspectRatio: "16:9" },
  carre: { width: 1200, height: 1200, orientation: "square", aspectRatio: "1:1" },
  affiche: { width: 1080, height: 1920, orientation: "portrait", aspectRatio: "9:16" },
  infographie: { width: 1200, height: 1600, orientation: "portrait", aspectRatio: "3:4" },
  editorial: { width: 1200, height: 800, orientation: "landscape", aspectRatio: "3:2" },
  photo: { width: 1920, height: 1080, orientation: "landscape", aspectRatio: "16:9" },
  dataviz: { width: 1200, height: 900, orientation: "landscape", aspectRatio: "4:3" },
  logo: { width: 500, height: 200, orientation: "landscape", aspectRatio: "5:2" },
};

const MODULE_LABELS = {
  audit: "Audit IA",
  interventions: "Formation IA",
  implementations: "Automatisation IA",
  "un-a-un": "Accompagnement 1-to-1",
  graphique: "Graphique / Dataviz",
  logo: "Logo Axion-IA",
  proposition: "Proposition de valeur",
  ville: "Présence locale",
};

function detectType(slug) {
  if (slug.endsWith("-banniere") || slug.includes("-banniere-")) return "banniere";
  if (slug.endsWith("-carre") || slug.includes("-carre-")) return "carre";
  if (slug.endsWith("-affiche")) return "affiche";
  if (slug.endsWith("-infographie")) return "infographie";
  if (slug.endsWith("-editorial")) return "editorial";
  if (slug.endsWith("-dataviz")) return "dataviz";
  if (slug.includes("-logo-") || slug.includes("-icone-")) return "logo";
  if (slug.endsWith("-photo-carre")) return "carre";
  if (slug.endsWith("-photo-banniere") || slug.includes("-photo")) return "photo";
  return "banniere";
}

function slugToTitle(slug) {
  return slug
    .replace(/^axion-ia-/, "")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bIa\b/g, "IA")
    .replace(/\bTpe\b/g, "TPE")
    .replace(/\bPme\b/g, "PME")
    .replace(/\bEti\b/g, "ETI")
    .replace(/\bRoi\b/g, "ROI")
    .replace(/\bKpi\b/g, "KPI");
}

const IMAGE_ENTRIES = [
  // ── AUDIT (17) ────────────────────────────────────────────────────────────
  {
    slug: "axion-ia-audit-ia-entreprise-prete-intelligence-artificielle-banniere",
    module: "audits",
    keywordsPrimary: "audit IA entreprise",
  },
  {
    slug: "axion-ia-audit-ia-avantage-competitif-decisions-resultats-banniere",
    module: "audits",
    keywordsPrimary: "audit IA avantage compétitif",
  },
  {
    slug: "axion-ia-audit-ia-transformer-defis-opportunites-leviers-valeur-banniere",
    module: "audits",
    keywordsPrimary: "audit IA transformation",
  },
  {
    slug: "axion-ia-publicite-outdoor-ia-rapporte-concretement-productivite-affiche",
    module: "audits",
    targetFormat: "affiche",
    keywordsPrimary: "publicité outdoor IA productivité",
  },
  {
    slug: "axion-ia-audit-ia-levier-croissance-mesurable-cartographie-roi-banniere",
    module: "audits",
    keywordsPrimary: "audit IA ROI croissance",
  },
  {
    slug: "axion-ia-audit-ia-solutions-artisans-commercants-tpe-pme-eti-banniere",
    module: "audits",
    keywordsPrimary: "audit IA TPE PME ETI",
  },
  {
    slug: "axion-ia-audit-processus-automatiser-temps-couts-productivite-infographie",
    module: "audits",
    keywordsPrimary: "audit processus automatisation",
  },
  {
    slug: "axion-ia-audit-entreprise-metro-gagner-temps-reduire-couts-affiche",
    module: "audits",
    targetFormat: "affiche",
    keywordsPrimary: "audit IA gagner temps coûts",
  },
  {
    slug: "axion-ia-audit-ia-methode-5-etapes-analyse-roi-recommandations-infographie",
    module: "audits",
    keywordsPrimary: "méthode audit IA 5 étapes",
  },
  {
    slug: "axion-ia-citation-avenir-prepare-aujourd-hui-comprendre-agir-editorial",
    module: "audits",
    keywordsPrimary: "citation IA avenir préparation",
  },
  {
    slug: "axion-ia-citation-clarte-serenite-resultats-toujours-editorial",
    module: "audits",
    keywordsPrimary: "citation IA clarté sérénité",
  },
  {
    slug: "axion-ia-audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre",
    module: "audits",
    keywordsPrimary: "audit IA rentable ROI garanti",
  },
  {
    slug: "axion-ia-audit-ia-vous-gagnez-temps-argent-zero-perte-100-gain-carre",
    module: "audits",
    keywordsPrimary: "audit IA gain temps argent",
  },
  {
    slug: "axion-ia-audit-ia-plus-valeur-moins-perte-performances-decuplees-carre",
    module: "audits",
    keywordsPrimary: "audit IA valeur performance",
  },
  {
    slug: "axion-ia-audit-ia-chaos-ordre-performance-gain-temps-couts-carre",
    module: "audits",
    keywordsPrimary: "audit IA chaos ordre performance",
  },
  {
    slug: "axion-ia-audit-ia-une-journee-mois-gagnes-switch-on-carre",
    module: "audits",
    keywordsPrimary: "audit IA une journée mois gagné",
  },
  {
    slug: "axion-ia-audit-ia-votre-avance-concurrents-benchmark-carre",
    module: "audits",
    keywordsPrimary: "audit IA avance concurrents benchmark",
  },
  // ── FORMATION (15) ────────────────────────────────────────────────────────
  {
    slug: "axion-ia-formation-ia-1-jour-sur-mesure-generique-reserver-carre",
    module: "interventions",
    keywordsPrimary: "formation IA 1 jour sur mesure",
  },
  {
    slug: "axion-ia-intervention-ia-rapide-resultats-concrets-entreprise-carre",
    module: "interventions",
    keywordsPrimary: "intervention IA résultats concrets",
  },
  {
    slug: "axion-ia-formation-ia-comprendre-creer-transformer-humaine-augmentee-banniere",
    module: "interventions",
    keywordsPrimary: "formation IA comprendre créer transformer",
  },
  {
    slug: "axion-ia-intervention-ia-france-toutes-regions-photo-banniere",
    module: "interventions",
    keywordsPrimary: "intervention IA France toutes régions",
  },
  {
    slug: "axion-ia-formation-acculturation-ia-tpe-pme-eti-2026-photo-banniere",
    module: "interventions",
    keywordsPrimary: "formation acculturation IA TPE PME ETI 2026",
  },
  {
    slug: "axion-ia-citation-intelligence-artificielle-valeur-impact-editorial",
    module: "interventions",
    keywordsPrimary: "citation IA valeur impact",
  },
  {
    slug: "axion-ia-citation-ia-ne-remplace-pas-humain-revele-potentiel-editorial",
    module: "interventions",
    keywordsPrimary: "citation IA humain potentiel",
  },
  {
    slug: "axion-ia-formation-ia-vous-gagnez-concretement-5-benefices-banniere",
    module: "interventions",
    keywordsPrimary: "formation IA 5 bénéfices concrets",
  },
  {
    slug: "axion-ia-citation-investir-connaissance-liberte-demain-editorial",
    module: "interventions",
    keywordsPrimary: "citation investir connaissance liberté",
  },
  {
    slug: "axion-ia-formation-ia-benefices-premier-jour-formateur-photo-carre",
    module: "interventions",
    keywordsPrimary: "formation IA bénéfices premier jour",
  },
  {
    slug: "axion-ia-formation-ia-avant-apres-une-journee-resultats-photo-carre",
    module: "interventions",
    keywordsPrimary: "formation IA avant après résultats",
  },
  {
    slug: "axion-ia-formation-ia-moins-stress-clarte-une-journee-photo-banniere",
    module: "interventions",
    keywordsPrimary: "formation IA stress clarté",
  },
  {
    slug: "axion-ia-formation-equipe-ia-40-pourcent-productivite-100-mesure-carre",
    module: "interventions",
    keywordsPrimary: "formation équipe IA productivité 40%",
  },
  {
    slug: "axion-ia-formation-1-jour-progresser-sur-mesure-generique-carre",
    module: "interventions",
    keywordsPrimary: "formation IA 1 jour progresser",
  },
  {
    slug: "axion-ia-formation-ia-1-jour-reserver-session-carre",
    module: "interventions",
    keywordsPrimary: "formation IA 1 jour réserver",
  },
  // ── AUTOMATISATION (4) ────────────────────────────────────────────────────
  {
    slug: "axion-ia-automatisation-ia-benefices-concrets-mesurables-durables-banniere",
    module: "implementations",
    keywordsPrimary: "automatisation IA bénéfices mesurables",
  },
  {
    slug: "axion-ia-automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre",
    module: "implementations",
    keywordsPrimary: "automatisation IA avant après tableau de bord",
  },
  {
    slug: "axion-ia-automatisation-ia-performance-86-pourcent-gain-temps-couts-carre",
    module: "implementations",
    keywordsPrimary: "automatisation IA performance gain temps coûts",
  },
  {
    slug: "axion-ia-automatisation-ia-triangle-temps-couts-resultats-100-gagnant-carre",
    module: "implementations",
    keywordsPrimary: "automatisation IA triangle performance",
  },
  // ── DIRIGEANT (6) ─────────────────────────────────────────────────────────
  {
    slug: "axion-ia-dirigeant-1to1-ouvrir-ralentit-entreprise-12h-semaine-photo-banniere",
    module: "un-a-un",
    subModule: "dirigeant",
    keywordsPrimary: "accompagnement dirigeant 1to1 IA",
  },
  {
    slug: "axion-ia-dirigeant-1to1-reprendre-controle-journee-avant-apres-photo-banniere",
    module: "un-a-un",
    subModule: "dirigeant",
    keywordsPrimary: "dirigeant reprendre contrôle IA",
  },
  {
    slug: "axion-ia-dirigeant-1to1-temps-plus-grand-atout-liberer-sablier-photo-banniere",
    module: "un-a-un",
    subModule: "dirigeant",
    keywordsPrimary: "dirigeant temps atout libérer IA",
  },
  {
    slug: "axion-ia-dirigeant-1to1-moins-stress-clarte-performance-photo-banniere",
    module: "un-a-un",
    subModule: "dirigeant",
    keywordsPrimary: "dirigeant stress clarté performance IA",
  },
  {
    slug: "axion-ia-dirigeant-1to1-moins-subir-plus-piloter-impact-durable-photo-banniere",
    module: "un-a-un",
    subModule: "dirigeant",
    keywordsPrimary: "dirigeant piloter impact durable IA",
  },
  {
    slug: "axion-ia-dirigeant-1to1-15h-liberees-35-efficacite-25-productivite-infographie",
    module: "un-a-un",
    subModule: "dirigeant",
    keywordsPrimary: "dirigeant 15h libérées efficacité productivité",
  },
  // ── ÉQUIPE (2) ────────────────────────────────────────────────────────────
  {
    slug: "axion-ia-equipe-1to1-tous-profils-manager-rh-marketing-ops-photo-banniere",
    module: "un-a-un",
    subModule: "equipe",
    keywordsPrimary: "accompagnement équipe 1to1 IA",
  },
  {
    slug: "axion-ia-equipe-1to1-une-personne-grandir-competence-performance-photo-carre",
    module: "un-a-un",
    subModule: "equipe",
    keywordsPrimary: "équipe 1to1 compétence performance IA",
  },
  // ── GRAPHIQUES (5) ────────────────────────────────────────────────────────
  {
    slug: "axion-ia-graphique-processus-5-etapes-timeline-infographie",
    module: "graphique",
    keywordsPrimary: "processus IA 5 étapes timeline",
  },
  {
    slug: "axion-ia-graphique-performance-ia-kpi-20-60-pourcent-dataviz",
    module: "graphique",
    keywordsPrimary: "performance IA KPI 20-60%",
  },
  {
    slug: "axion-ia-graphique-adoption-ia-72-pourcent-2024-mckinsey-dataviz",
    module: "graphique",
    keywordsPrimary: "adoption IA 72% McKinsey 2024",
  },
  {
    slug: "axion-ia-graphique-ia-imperatif-performance-fosse-concurrentiel-dataviz",
    module: "graphique",
    keywordsPrimary: "IA impératif fossé concurrentiel",
  },
  {
    slug: "axion-ia-graphique-ia-maintenant-attendre-explorer-integrer-dominer-infographie",
    module: "graphique",
    keywordsPrimary: "IA maintenant explorer intégrer dominer",
  },
  // ── LOGOS (7) ─────────────────────────────────────────────────────────────
  {
    slug: "axion-ia-logo-horizontal-fond-blanc-bordure-orange",
    module: "logo",
    isAiGenerated: false,
    sourceType: "original",
    keywordsPrimary: "logo Axion-IA horizontal fond blanc",
  },
  {
    slug: "axion-ia-logo-horizontal-transparent",
    module: "logo",
    isAiGenerated: false,
    sourceType: "original",
    keywordsPrimary: "logo Axion-IA horizontal transparent",
  },
  {
    slug: "axion-ia-logo-horizontal-fond-blanc",
    module: "logo",
    isAiGenerated: false,
    sourceType: "original",
    keywordsPrimary: "logo Axion-IA horizontal",
  },
  {
    slug: "axion-ia-logo-horizontal-fond-blanc-500px",
    module: "logo",
    isAiGenerated: false,
    sourceType: "original",
    keywordsPrimary: "logo Axion-IA 500px",
  },
  {
    slug: "axion-ia-icone-app-fond-creme",
    module: "logo",
    isAiGenerated: false,
    sourceType: "original",
    keywordsPrimary: "icône application Axion-IA fond crème",
  },
  {
    slug: "axion-ia-icone-app-fond-creme-500px",
    module: "logo",
    isAiGenerated: false,
    sourceType: "original",
    keywordsPrimary: "icône application Axion-IA 500px",
  },
  {
    slug: "axion-ia-icone-app-transparent",
    module: "logo",
    isAiGenerated: false,
    sourceType: "original",
    keywordsPrimary: "icône application Axion-IA transparent",
  },
  // ── PROPOSITIONS (11) ─────────────────────────────────────────────────────
  {
    slug: "axion-ia-proposition-outdoor-formations-audit-implementations-affiche",
    module: "proposition",
    targetFormat: "affiche",
    keywordsPrimary: "Axion-IA services formations audit implémentations",
  },
  {
    slug: "axion-ia-proposition-showroom-mur-services-formations-audit-photo",
    module: "proposition",
    keywordsPrimary: "Axion-IA showroom services",
  },
  {
    slug: "axion-ia-proposition-ia-pour-tous-artisans-tpe-pme-banniere",
    module: "proposition",
    keywordsPrimary: "IA pour tous artisans TPE PME",
  },
  {
    slug: "axion-ia-proposition-globe-4-services-formations-audit-implementations-carre",
    module: "proposition",
    keywordsPrimary: "Axion-IA 4 services globe",
  },
  {
    slug: "axion-ia-proposition-booster-productivite-equipes-automatiser-affiche",
    module: "proposition",
    targetFormat: "affiche",
    keywordsPrimary: "booster productivité équipes automatiser IA",
  },
  {
    slug: "axion-ia-proposition-solutions-ia-chaque-realite-5-secteurs-banniere",
    module: "proposition",
    keywordsPrimary: "solutions IA 5 secteurs",
  },
  {
    slug: "axion-ia-proposition-temps-precieux-taches-processus-intelligents-carre",
    module: "proposition",
    keywordsPrimary: "temps précieux processus intelligents IA",
  },
  {
    slug: "axion-ia-proposition-moins-taches-plus-valeur-carre",
    module: "proposition",
    keywordsPrimary: "moins tâches plus valeur IA",
  },
  {
    slug: "axion-ia-proposition-ia-simplifie-interventions-photo-banniere",
    module: "proposition",
    keywordsPrimary: "IA simplifie interventions",
  },
  {
    slug: "axion-ia-proposition-temps-vers-argent-croissance-photo-banniere",
    module: "proposition",
    keywordsPrimary: "temps vers argent croissance IA",
  },
  {
    slug: "axion-ia-equipe-ia-service-humain-12-personnes-photo-groupe",
    module: "proposition",
    keywordsPrimary: "équipe Axion-IA 12 personnes service humain",
  },
  // ── VILLES (5) ────────────────────────────────────────────────────────────
  {
    slug: "axion-ia-paris-consultante-tour-eiffel-performance-28-pourcent-banniere",
    module: "ville",
    targetCity: "Paris",
    geoPosition: "48.8566;2.3522",
    geoPlacename: "Paris, Île-de-France, France",
    keywordsPrimary: "consultant IA Paris Tour Eiffel",
  },
  {
    slug: "axion-ia-paris-ia-reussite-entreprise-sacre-coeur-banniere",
    module: "ville",
    targetCity: "Paris",
    geoPosition: "48.8566;2.3522",
    geoPlacename: "Paris, Île-de-France, France",
    keywordsPrimary: "IA réussite entreprise Paris Sacré-Cœur",
  },
  {
    slug: "axion-ia-paris-tour-eiffel-services-ia-carte-france-carre",
    module: "ville",
    targetCity: "Paris",
    geoPosition: "48.8566;2.3522",
    geoPlacename: "Paris, Île-de-France, France",
    keywordsPrimary: "services IA Paris Tour Eiffel France",
  },
  {
    slug: "axion-ia-paris-formation-ia-haussmann-se-former-comprendre-agir-banniere",
    module: "ville",
    targetCity: "Paris",
    geoPosition: "48.8566;2.3522",
    geoPlacename: "Paris, Île-de-France, France",
    keywordsPrimary: "formation IA Paris Haussmann",
  },
  {
    slug: "axion-ia-lyon-formation-ia-presquile-fourviere-se-former-banniere",
    module: "ville",
    targetCity: "Lyon",
    geoPosition: "45.764;4.8357",
    geoPlacename: "Lyon, Auvergne-Rhône-Alpes, France",
    keywordsPrimary: "formation IA Lyon Presqu'île Fourvière",
  },
  // ── IMPLÉMENTATIONS — Devis & Commercial (4) ─────────────────────────────
  {
    slug: "axion-ia-devis-automatise-30-secondes-envoi-gain-temps-banniere",
    module: "implementations",
    subModule: "devis-auto",
    keywordsPrimary: "devis automatisé 30 secondes envoi IA PME",
  },
  {
    slug: "axion-ia-devis-envoye-28-secondes-avant-raccrochage-client-affiche",
    module: "implementations",
    subModule: "devis-auto",
    keywordsPrimary: "devis envoyé 28 secondes avant raccrochage client IA",
  },
  {
    slug: "axion-ia-transformation-chaos-devis-rentabilite-croissance-banniere",
    module: "implementations",
    subModule: "devis-auto",
    keywordsPrimary: "transformation chaos devis rentabilité croissance IA",
  },
  {
    slug: "axion-ia-5-heures-saisie-supprimees-gain-temps-entreprise-ia-banniere",
    module: "implementations",
    subModule: "saisie-auto",
    keywordsPrimary: "5 heures saisie supprimées gain temps entreprise IA",
  },
  // ── IMPLÉMENTATIONS — Facturation & Comptabilité (4) ─────────────────────
  {
    slug: "axion-ia-facturation-automatique-flux-ia-tva-zero-saisie-infographie",
    module: "implementations",
    subModule: "facturation-auto",
    keywordsPrimary: "facturation automatique IA TVA zéro saisie manuelle",
  },
  {
    slug: "axion-ia-flux-facturation-ia-zero-saisie-manuelle-infographie",
    module: "implementations",
    subModule: "facturation-auto",
    keywordsPrimary: "flux facturation IA zéro saisie manuelle mission encaissement",
  },
  {
    slug: "axion-ia-gestion-factures-comptabilite-capture-extraction-validation-ia-banniere",
    module: "implementations",
    subModule: "comptabilite-auto",
    keywordsPrimary: "gestion factures comptabilité capture extraction validation IA",
  },
  {
    slug: "axion-ia-validation-document-tampon-comptabilite-controle-ia-carre",
    module: "implementations",
    subModule: "comptabilite-auto",
    keywordsPrimary: "validation document tampon comptabilité contrôle IA automatique",
  },
  // ── IMPLÉMENTATIONS — Gestion Emails & Messagerie (5) ────────────────────
  {
    slug: "axion-ia-tri-emails-847-recus-1-compte-ia-carre",
    module: "implementations",
    subModule: "gestion-emails",
    keywordsPrimary: "tri emails 847 reçus 1 compte IA automatique",
  },
  {
    slug: "axion-ia-inondation-emails-mur-brisant-automatisation-ia-banniere",
    module: "implementations",
    subModule: "gestion-emails",
    keywordsPrimary: "inondation emails mur automatisation IA protection",
  },
  {
    slug: "axion-ia-tri-emails-inbox-3h-a-20min-entonnoir-ia-banniere",
    module: "implementations",
    subModule: "gestion-emails",
    keywordsPrimary: "tri emails inbox 3h à 20min entonnoir IA automatique",
  },
  {
    slug: "axion-ia-boite-mail-liberte-automatisation-emails-ia-affiche",
    module: "implementations",
    subModule: "gestion-emails",
    keywordsPrimary: "boîte mail liberté automatisation emails IA",
  },
  {
    slug: "axion-ia-envoi-message-numerique-automatique-campagne-email-affiche",
    module: "implementations",
    subModule: "email-auto",
    keywordsPrimary: "envoi message numérique automatique campagne email IA",
  },
  // ── IMPLÉMENTATIONS — Courrier & Documents (2) ───────────────────────────
  {
    slug: "axion-ia-traitement-courrier-intelligent-ia-3h-a-20min-affiche",
    module: "implementations",
    subModule: "gestion-courrier",
    keywordsPrimary: "traitement courrier intelligent IA 3h à 20min automatique",
  },
  {
    slug: "axion-ia-tampon-validation-encre-terracotta-automatisation-documents-banniere",
    module: "implementations",
    subModule: "gestion-courrier",
    keywordsPrimary: "tampon validation document automatisation IA terracotta",
  },
  // ── IMPLÉMENTATIONS — Relance & CRM Client (5) ───────────────────────────
  {
    slug: "axion-ia-relance-clients-zero-manuel-100-pourcent-automatique-carre",
    module: "implementations",
    subModule: "relance-client",
    keywordsPrimary: "relance clients zéro manuel 100% automatique IA",
  },
  {
    slug: "axion-ia-accueil-client-vip-automatique-onboarding-crm-banniere",
    module: "implementations",
    subModule: "crm-client",
    keywordsPrimary: "accueil client VIP automatique onboarding CRM IA",
  },
  {
    slug: "axion-ia-relance-clients-nuit-virement-3200-euros-ia-carre",
    module: "implementations",
    subModule: "relance-client",
    keywordsPrimary: "relance clients nuit virement 3200€ IA automatique",
  },
  {
    slug: "axion-ia-relance-clients-boutique-sms-anniversaire-fidelisation-ia-carre",
    module: "implementations",
    subModule: "relance-client",
    keywordsPrimary: "relance clients boutique SMS anniversaire fidélisation IA",
  },
  {
    slug: "axion-ia-crm-boutique-12-clients-absents-34-pourcent-retour-relance-carre",
    module: "implementations",
    subModule: "crm-boutique",
    keywordsPrimary: "CRM boutique 12 clients absents 34% retour relance IA",
  },
  // ── IMPLÉMENTATIONS — Réunions & Compte-Rendus (5) ───────────────────────
  {
    slug: "axion-ia-reunion-chaos-ia-clarifie-contexte-decision-actions-affiche",
    module: "implementations",
    subModule: "compte-rendu-ia",
    keywordsPrimary: "réunion chaos IA clarifié contexte décision actions automatisé",
  },
  {
    slug: "axion-ia-reunion-1-heure-compte-rendu-4-minutes-ia-sablier-banniere",
    module: "implementations",
    subModule: "compte-rendu-ia",
    keywordsPrimary: "réunion 1 heure compte-rendu 4 minutes IA sablier",
  },
  {
    slug: "axion-ia-reunion-compte-rendu-ia-vue-aerienne-table-carre",
    module: "implementations",
    subModule: "compte-rendu-ia",
    keywordsPrimary: "réunion compte-rendu IA automatique vue aérienne table",
  },
  {
    slug: "axion-ia-compte-rendu-reunion-ecrit-automatiquement-equipe-bureau-banniere",
    module: "implementations",
    subModule: "compte-rendu-ia",
    keywordsPrimary: "compte-rendu réunion écrit automatiquement équipe bureau IA",
  },
  {
    slug: "axion-ia-transcription-reunion-microphone-60min-a-5min-ia-banniere",
    module: "implementations",
    subModule: "compte-rendu-ia",
    keywordsPrimary: "transcription réunion microphone 60min à 5min IA",
  },
  // ── IMPLÉMENTATIONS — Transcription & Analyse (2) ────────────────────────
  {
    slug: "axion-ia-transcription-audio-flux-donnees-ia-automatique-carre",
    module: "implementations",
    subModule: "transcription-ia",
    keywordsPrimary: "transcription audio flux données IA automatique",
  },
  {
    slug: "axion-ia-cerveau-ia-analyse-donnees-60-min-a-4-min-carre",
    module: "implementations",
    subModule: "analyse-ia",
    keywordsPrimary: "cerveau IA analyse données 60 minutes à 4 minutes",
  },
  // ── IMPLÉMENTATIONS — Commandes Fournisseurs (3) ─────────────────────────
  {
    slug: "axion-ia-commande-fournisseur-45min-a-0min-automatique-boulangerie-carre",
    module: "implementations",
    subModule: "commande-fournisseur",
    keywordsPrimary: "commande fournisseur 45min à 0min automatique boulangerie IA",
  },
  {
    slug: "axion-ia-commande-farine-boulangerie-automatique-sans-saisie-carre",
    module: "implementations",
    subModule: "commande-fournisseur",
    keywordsPrimary: "commande farine boulangerie automatique sans saisie IA",
  },
  {
    slug: "axion-ia-commande-fournisseur-5-etapes-ventes-stock-boulangerie-carre",
    module: "implementations",
    subModule: "commande-fournisseur",
    keywordsPrimary: "commande fournisseur 5 étapes ventes stock boulangerie IA",
  },
  // ── IMPLÉMENTATIONS — Stocks & Boucherie (5) ─────────────────────────────
  {
    slug: "axion-ia-gestion-stocks-boucherie-zero-rupture-zero-surstock-ia-carre",
    module: "implementations",
    subModule: "gestion-stocks",
    keywordsPrimary: "gestion stocks boucherie zéro rupture zéro surstock IA",
  },
  {
    slug: "axion-ia-optimisation-vente-viande-boucherie-flux-ia-carre",
    module: "implementations",
    subModule: "gestion-stocks",
    keywordsPrimary: "optimisation vente viande boucherie flux IA automatisé",
  },
  {
    slug: "axion-ia-reduction-dechets-viande-300-a-47-euros-reassort-ia-carre",
    module: "implementations",
    subModule: "gestion-stocks",
    keywordsPrimary: "réduction déchets viande 300€ à 47€ réassort automatique IA",
  },
  {
    slug: "axion-ia-tableau-bord-boucherie-zero-invendu-zero-rupture-zero-calcul-carre",
    module: "implementations",
    subModule: "gestion-stocks",
    keywordsPrimary: "tableau bord boucherie zéro invendu zéro rupture zéro calcul IA",
  },
  {
    slug: "axion-ia-gestion-stocks-prevision-j45-commandes-automatiques-ia-infographie",
    module: "implementations",
    subModule: "gestion-stocks",
    keywordsPrimary: "gestion stocks prévision J+45 commandes automatiques IA",
  },
  // ── IMPLÉMENTATIONS — Recrutement & RH (6) ───────────────────────────────
  {
    slug: "axion-ia-recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere",
    module: "implementations",
    subModule: "recrutement-auto",
    keywordsPrimary: "recrutement IA 8 semaines à 3 semaines 80% automatisé",
  },
  {
    slug: "axion-ia-onboarding-rh-j-5-j90-90-pourcent-automatise-collaborateur-banniere",
    module: "implementations",
    subModule: "onboarding-rh",
    keywordsPrimary: "onboarding RH J-5 à J+90 90% automatisé collaborateur IA",
  },
  {
    slug: "axion-ia-selection-cv-200-candidatures-3-minutes-entonnoir-ia-banniere",
    module: "implementations",
    subModule: "recrutement-auto",
    keywordsPrimary: "sélection CV 200 candidatures 3 minutes entonnoir IA",
  },
  {
    slug: "axion-ia-meilleur-candidat-etoile-or-parmi-200-cv-3-min-banniere",
    module: "implementations",
    subModule: "recrutement-auto",
    keywordsPrimary: "meilleur candidat étoile or parmi 200 CV 3 minutes IA",
  },
  {
    slug: "axion-ia-selection-meilleur-candidat-pyramide-cv-ia-affiche",
    module: "implementations",
    subModule: "recrutement-auto",
    keywordsPrimary: "sélection meilleur candidat pyramide CV le bon trouvé IA",
  },
  {
    slug: "axion-ia-detection-profil-ideal-foule-ia-ne-cherche-pas-elle-trouve-carre",
    module: "implementations",
    subModule: "recrutement-auto",
    keywordsPrimary: "détection profil idéal foule IA ne cherche pas elle trouve",
  },
  // ── IMPLÉMENTATIONS — Support Client & Réclamations (2) ──────────────────
  {
    slug: "axion-ia-traitement-reclamations-312-semaine-4-minutes-ia-banniere",
    module: "implementations",
    subModule: "support-client",
    keywordsPrimary: "traitement réclamations 312 par semaine 4 minutes IA",
  },
  {
    slug: "axion-ia-support-client-reclamation-reponse-ia-34-secondes-affiche",
    module: "implementations",
    subModule: "support-client",
    keywordsPrimary: "support client réclamation réponse IA 34 secondes automatique",
  },
  // ── IMPLÉMENTATIONS — Analyse Contrats (1) ───────────────────────────────
  {
    slug: "axion-ia-analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere",
    module: "implementations",
    subModule: "analyse-contrats",
    keywordsPrimary: "analyse contrat clauses risque 68 pages 2 minutes IA",
  },
  // ── IMPLÉMENTATIONS — Lead & Marketing Automation (3) ────────────────────
  {
    slug: "axion-ia-pipeline-lead-ia-zero-intervention-humaine-7-etapes-banniere",
    module: "implementations",
    subModule: "lead-scoring",
    keywordsPrimary: "pipeline lead IA zéro intervention humaine 7 étapes automatique",
  },
  {
    slug: "axion-ia-pipeline-marketing-lead-qualifie-scoring-crm-ia-banniere",
    module: "implementations",
    subModule: "marketing-auto",
    keywordsPrimary: "pipeline marketing lead qualifié scoring CRM IA",
  },
  {
    slug: "axion-ia-crm-scoring-contacts-action-automatique-bon-moment-banniere",
    module: "implementations",
    subModule: "crm-scoring",
    keywordsPrimary: "CRM scoring contacts action automatique bon moment IA",
  },
  // ── IMPLÉMENTATIONS — Reporting & Tableaux de Bord (4) ───────────────────
  {
    slug: "axion-ia-rapport-performance-hebdomadaire-automatique-lundi-matin-banniere",
    module: "implementations",
    subModule: "reporting-auto",
    keywordsPrimary: "rapport performance hebdomadaire automatique lundi matin IA",
  },
  {
    slug: "axion-ia-reporting-executif-ca-1248000-euros-marge-leads-ia-banniere",
    module: "implementations",
    subModule: "reporting-executif",
    keywordsPrimary: "reporting exécutif CA 1.248.000€ marge brute leads IA",
  },
  {
    slug: "axion-ia-prevision-tresorerie-90-jours-zero-saisie-zero-surprise-banniere",
    module: "implementations",
    subModule: "tresorerie-ia",
    keywordsPrimary: "prévision trésorerie 90 jours zéro saisie zéro surprise IA",
  },
  {
    slug: "axion-ia-gain-productivite-45-pourcent-bureau-implementation-ia-banniere",
    module: "implementations",
    subModule: "productivite",
    keywordsPrimary: "gain productivité 45% bureau implémentation IA",
  },
  // ── IMPLÉMENTATIONS — Veille & Marchés Publics (3) ───────────────────────
  {
    slug: "axion-ia-veille-concurrentielle-847-sources-12-signaux-ia-banniere",
    module: "implementations",
    subModule: "veille-concurrentielle",
    keywordsPrimary: "veille concurrentielle 847 sources 12 signaux détectés IA",
  },
  {
    slug: "axion-ia-veille-marches-publics-47000-sources-opportunites-ia-banniere",
    module: "implementations",
    subModule: "marches-publics",
    keywordsPrimary: "veille marchés publics 47000 sources opportunités IA",
  },
  {
    slug: "axion-ia-marches-publics-score-opportunites-dossier-prepare-ia-banniere",
    module: "implementations",
    subModule: "marches-publics",
    keywordsPrimary: "marchés publics score opportunités dossier préparé IA",
  },
  // ── IMPLÉMENTATIONS — Dispatch & Planning Chantier (2) ───────────────────
  {
    slug: "axion-ia-dispatch-interventions-carte-technicien-bon-endroit-ia-banniere",
    module: "implementations",
    subModule: "dispatch-interventions",
    keywordsPrimary: "dispatch interventions carte technicien bon endroit IA automatique",
  },
  {
    slug: "axion-ia-planning-chantier-gantt-ia-conflits-detectes-temps-reel-banniere",
    module: "implementations",
    subModule: "planification-chantier",
    keywordsPrimary: "planning chantier Gantt IA conflits détectés temps réel",
  },
  // ── IMPLÉMENTATIONS — Web & Personnalisation (1) ─────────────────────────
  {
    slug: "axion-ia-personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere",
    module: "implementations",
    subModule: "personnalisation-web",
    keywordsPrimary: "personnalisation temps réel 2847 visiteurs expérience unique IA",
  },
  // ── IMPLÉMENTATIONS — Contenu, Process & Architecture (4) ────────────────
  {
    slug: "axion-ia-generation-contenu-6-formats-4-minutes-brief-ia-infographie",
    module: "implementations",
    subModule: "generation-contenu",
    keywordsPrimary: "génération contenu 6 formats 4 minutes brief IA automatique",
  },
  {
    slug: "axion-ia-equilibre-moins-effort-plus-resultats-optimisation-ia-carre",
    module: "implementations",
    subModule: "optimisation-processus",
    keywordsPrimary: "équilibre moins effort plus résultats optimisation IA",
  },
  {
    slug: "axion-ia-comparatif-actions-humaines-vs-automatisation-ia-7-etapes-infographie",
    module: "implementations",
    subModule: "comparaison-ia",
    keywordsPrimary: "comparatif actions humaines vs automatisation IA 7 étapes",
  },
  {
    slug: "axion-ia-architecture-groupe-international-consolidation-financiere-rh-banniere",
    module: "implementations",
    subModule: "consolidation-groupe",
    keywordsPrimary: "architecture groupe international consolidation financière RH IA",
  },
];

// ─── Lot « Mise en situation » (Williams Jullin, 8 images) ───────────────────
//
// Données lues dans `docs/image-bank/williams/fiches.json` (source unique, jamais
// recopiée ici). ⚠️ `docs` est exclu de l'image Docker (.dockerignore) ET ce script
// est copié seul dans /tmp du conteneur : le workflow `image-bank-seed.yml` copie
// donc aussi le fichier à côté du script, sous le nom ci-dessous.
//
// Contrat de ce lot (différent des 133 images ci-dessus) :
//  - création SEULE : un slug déjà en base n'est jamais touché (ni texte, ni
//    `isPublished`, ni `isActive`) — une image dépubliée le reste ;
//  - tous les textes de la fiche, dont `metaTitle`, sont posés dès la création,
//    donc `enrich-images.cjs` (filtre « sans metaTitle ») ne les sélectionne
//    jamais : aucun appel API payant ;
//  - dimensions, orientation et ratio viennent du fichier, pas du slug ;
//  - `isAiGenerated: true` : drapeau interne, que ni la page, ni le JSON-LD, ni
//    les sitemaps ne lisent (cf. PR) — aucun texte visible « générée par IA ».
// Garde : `tests/unit/seo/seed-images-fiches-williams.spec.ts`.
const NOM_FICHIER_FICHES = "fiches-williams-8.json";

function cheminsFiches() {
  return [
    process.env.SEED_FICHES_FILE,
    path.join(__dirname, NOM_FICHIER_FICHES), // conteneur : à côté du script (/tmp)
    path.join(__dirname, "..", "docs", "image-bank", "williams", "fiches.json"), // dépôt
  ].filter(Boolean);
}

function lireFiches() {
  for (const chemin of cheminsFiches()) {
    if (fs.existsSync(chemin)) return JSON.parse(fs.readFileSync(chemin, "utf8"));
  }
  throw new Error(`fiches introuvables (cherché : ${cheminsFiches().join(", ")})`);
}

// ─── Lots supplémentaires (création seule, mêmes règles que ci-dessus) ───────
//
// Chaque lot vit dans `docs/image-bank/<dossier>/fiches.json` ; le workflow le copie
// à côté du script sous `nom` (docs/ n'est pas dans l'image). Un lot absent est
// ignoré : un semis lancé avant la copie ne doit pas échouer. Un slug déjà présent
// dans un lot précédent est ignoré (le premier gagne).
const LOTS_SUPPLEMENTAIRES = [
  { dossier: "banque-2026-12", nom: "fiches-banque-2026-12.json" },
  { dossier: "banque-transfo-2026-12", nom: "fiches-transfo-2026-12.json" },
  { dossier: "banque-archi-2026-12", nom: "fiches-archi-2026-12.json" },
  { dossier: "banque-services-2026-12", nom: "fiches-services-2026-12.json" },
];

/** Toutes les fiches à semer : lot Williams + lots supplémentaires. SEED_FICHES_FILE = un seul fichier (tests). */
function lireToutesLesFiches() {
  if (process.env.SEED_FICHES_FILE) return lireFiches();
  const vues = new Set();
  const toutes = [];
  const ajouter = (liste) => {
    for (const e of liste) {
      if (vues.has(e.slug)) continue;
      vues.add(e.slug);
      toutes.push(e);
    }
  };
  ajouter(lireFiches());
  for (const lot of LOTS_SUPPLEMENTAIRES) {
    for (const chemin of [
      path.join(__dirname, lot.nom), // conteneur : à côté du script (/tmp)
      path.join(__dirname, "..", "docs", "image-bank", lot.dossier, "fiches.json"), // dépôt
    ]) {
      if (fs.existsSync(chemin)) {
        ajouter(JSON.parse(fs.readFileSync(chemin, "utf8")));
        break;
      }
    }
  }
  return toutes;
}

/**
 * Les fiches des 4 lots supplémentaires SEULEMENT (pas Williams), pour la portée
 * « maj-textes-lots ». SEED_FICHES_FILE = un seul fichier (tests).
 */
function lireFichesDesLots() {
  if (process.env.SEED_FICHES_FILE) return lireFiches();
  const vues = new Set();
  const lots = [];
  for (const lot of LOTS_SUPPLEMENTAIRES) {
    for (const chemin of [
      path.join(__dirname, lot.nom), // conteneur : à côté du script (/tmp)
      path.join(__dirname, "..", "docs", "image-bank", lot.dossier, "fiches.json"), // dépôt
    ]) {
      if (!fs.existsSync(chemin)) continue;
      for (const e of JSON.parse(fs.readFileSync(chemin, "utf8"))) {
        if (vues.has(e.slug)) continue;
        vues.add(e.slug);
        lots.push(e);
      }
      break;
    }
  }
  return lots;
}

// ─── Portée « maj-textes-lots » : mise à jour CIBLÉE des textes des fiches des lots ───
//
// Les 68 fiches des 4 lots sont créées en base par `semerFiches` (création seule : une
// fiche existante n'est jamais modifiée). Quand les textes du dépôt sont corrigés, cette
// portée les reporte en base, et RIEN D'AUTRE :
//  - seulement les slugs des 4 lots (jamais Williams, jamais une ancienne image) ;
//  - seulement les champs de texte : titre, titre et description méta, titre et description
//    OpenGraph, titre d'intégration, alt, légende, résumé, description, FAQ (traduction fr),
//    mots-clés (image) ;
//  - rien n'est créé : une image ou une traduction fr absente est ignorée ;
//  - ni `isPublished`, ni `isActive`, ni dimensions, ni chemins, ni licence, ni liens ;
//  - une fiche déjà identique n'est pas réécrite (donc `updatedAt` ne bouge pas) ;
//  - mode à blanc (`--a-blanc` ou SEED_A_BLANC=true) : compte, n'écrit rien.
// Garde : `tests/unit/seo/seed-images-maj-textes-lots.spec.ts`.
const CHAMPS_TEXTE_TRADUCTION = [
  "title",
  "alt",
  "caption",
  "description",
  "aiSummary",
  "metaTitle",
  "metaDescription",
  "ogTitle",
  "ogDescription",
  "embedTitle",
  "faq",
];
const CHAMPS_TEXTE_IMAGE = ["keywordsPrimary", "keywordsSecondary"];

/** JSON canonique (clés triées) : jsonb ne garde pas l'ordre des clés. */
function canonique(valeur) {
  if (valeur === undefined || valeur === null) return "null";
  if (Array.isArray(valeur)) return `[${valeur.map(canonique).join(",")}]`;
  if (typeof valeur === "object") {
    return `{${Object.keys(valeur)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonique(valeur[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(valeur);
}

/** Ce que la fiche du dépôt change dans la ligne lue en base : { image, traduction }. */
function ecartsDeTextes(entree, image, traduction) {
  const f = entree.fiche;
  const voulu = {
    ...f,
    keywordsPrimary: f.keywordsPrimary || null,
    keywordsSecondary: f.keywordsSecondary || null,
    faq: f.faq ?? null,
  };
  const ecart = (champs, ligne) => {
    const diff = {};
    for (const c of champs) {
      if (canonique(voulu[c] ?? null) !== canonique(ligne[c] ?? null)) diff[c] = voulu[c] ?? null;
    }
    return diff;
  };
  return {
    image: ecart(CHAMPS_TEXTE_IMAGE, image),
    traduction: ecart(CHAMPS_TEXTE_TRADUCTION, traduction),
  };
}

async function lireLignes(db, slug) {
  const image = await db.imageAsset.findUnique({
    where: { slug },
    select: { id: true, keywordsPrimary: true, keywordsSecondary: true },
  });
  if (!image) return null;
  const traduction = await db.imageAssetTranslation.findUnique({
    where: { imageId_languageCode: { imageId: image.id, languageCode: "fr" } },
    select: {
      id: true,
      title: true,
      alt: true,
      caption: true,
      description: true,
      aiSummary: true,
      metaTitle: true,
      metaDescription: true,
      ogTitle: true,
      ogDescription: true,
      embedTitle: true,
      faq: true,
    },
  });
  return traduction ? { image, traduction } : null;
}

/**
 * Reporte en base les textes des fiches des lots. `aBlanc` : aucune écriture.
 * Rend { total, absentes, aModifier, modifiees, inchangees, restantes, erreurs }.
 */
async function majTextesLots(db, fiches, { aBlanc = false, journal = console } = {}) {
  const bilan = {
    total: fiches.length,
    absentes: 0,
    aModifier: 0,
    modifiees: 0,
    inchangees: 0,
    restantes: 0,
    erreurs: 0,
  };
  for (const entree of fiches) {
    try {
      const lignes = await lireLignes(db, entree.slug);
      if (!lignes) {
        bilan.absentes++;
        journal.log(`  … [${entree.module}] ${entree.slug} (absente en base : rien créé)`);
        continue;
      }
      const ecarts = ecartsDeTextes(entree, lignes.image, lignes.traduction);
      const champs = [...Object.keys(ecarts.image), ...Object.keys(ecarts.traduction)];
      if (champs.length === 0) {
        bilan.inchangees++;
        continue;
      }
      bilan.aModifier++;
      if (aBlanc) {
        journal.log(`  ~ [${entree.module}] ${entree.slug} (à blanc : ${champs.join(", ")})`);
        continue;
      }
      if (Object.keys(ecarts.image).length > 0) {
        await db.imageAsset.update({ where: { id: lignes.image.id }, data: ecarts.image });
      }
      if (Object.keys(ecarts.traduction).length > 0) {
        await db.imageAssetTranslation.update({
          where: { id: lignes.traduction.id },
          data: ecarts.traduction,
        });
      }
      // Relecture : la fiche est-elle bien à jour ?
      const apres = await lireLignes(db, entree.slug);
      const reste = apres ? ecartsDeTextes(entree, apres.image, apres.traduction) : null;
      if (reste && Object.keys(reste.image).length + Object.keys(reste.traduction).length === 0) {
        bilan.modifiees++;
        journal.log(
          `  ✓ [${entree.module}] ${entree.slug} (textes mis à jour : ${champs.join(", ")})`,
        );
      } else {
        bilan.restantes++;
        journal.error(`  ✗ [${entree.module}] ${entree.slug}: écart restant après écriture`);
      }
    } catch (err) {
      journal.error(`  ✗ [${entree.module}] ${entree.slug}: ${err.message}`);
      bilan.erreurs++;
    }
  }
  return bilan;
}

function pgcd(a, b) {
  return b === 0 ? a : pgcd(b, a % b);
}

/** Orientation et ratio RÉELS d'après les dimensions du fichier. */
function geometrie(width, height) {
  const orientation = width === height ? "square" : width > height ? "landscape" : "portrait";
  const g = pgcd(width, height);
  let ratio = `${width / g}:${height / g}`;
  if (width / g > 20 || height / g > 20) {
    // Ratio exact illisible (ex. 561:701, termes > 20) : plus proche rapport simple à 1 % près.
    let meilleur = null;
    for (let a = 1; a <= 20; a++) {
      for (let b = 1; b <= 20; b++) {
        if (pgcd(a, b) !== 1) continue;
        const ecart = Math.abs(a / b - width / height) / (width / height);
        if (ecart <= 0.01 && (!meilleur || ecart < meilleur.ecart)) meilleur = { a, b, ecart };
      }
    }
    ratio = meilleur ? `${meilleur.a}:${meilleur.b}` : `${width}:${height}`.slice(0, 10);
  }
  return { orientation, aspectRatio: ratio };
}

/**
 * Crée (jamais ne modifie) les entrées du lot. Un slug déjà présent est ignoré.
 * `db` = client Prisma. Rend { crees, ignores, erreurs }.
 */
async function semerFiches(db, fiches, journal = console) {
  const bilan = { crees: 0, ignores: 0, erreurs: 0, attente: 0 };
  for (const entree of fiches) {
    const f = entree.fiche;
    try {
      const existant = await db.imageAsset.findUnique({
        where: { slug: entree.slug },
        select: { id: true },
      });
      const traduction = {
        languageCode: "fr",
        slug: entree.slug,
        title: f.title,
        alt: f.alt,
        caption: f.caption,
        description: f.description,
        aiSummary: f.aiSummary,
        metaTitle: f.metaTitle,
        metaDescription: f.metaDescription,
        ogTitle: f.ogTitle,
        ogDescription: f.ogDescription,
        embedTitle: f.embedTitle,
        faq: f.faq ?? null, // colonnes déclarées (G9-14b) : posées à la création seulement
        liens: f.liens ?? null,
        isPublished: true,
        publishedAt: new Date(),
      };
      if (existant) {
        // Image connue : on ne republie rien. Seul cas comblé : traduction FR
        // totalement absente (création interrompue) — jamais une ligne existante.
        const fr = await db.imageAssetTranslation.findUnique({
          where: { imageId_languageCode: { imageId: existant.id, languageCode: "fr" } },
          select: { id: true },
        });
        if (fr) {
          bilan.ignores++;
          continue;
        }
        await db.imageAssetTranslation.create({ data: { imageId: existant.id, ...traduction } });
        bilan.crees++;
        journal.log(`  ✓ [${entree.module}] ${entree.slug} (traduction FR créée)`);
        continue;
      }
      // Conteneur sans le fichier (semis lancé avant la mise en ligne de l'image) :
      // ne rien créer — une fiche publiée sans fichier serait en 404, et
      // thumbnailPath/fileSize resteraient figés (création seule). Au passage suivant.
      if (
        fs.existsSync(RACINE_PUBLIC) &&
        !fs.existsSync(path.join(RACINE_PUBLIC, `images/${entree.slug}.webp`))
      ) {
        bilan.attente++;
        journal.log(`  … [${entree.module}] ${entree.slug} (en attente : fichier absent)`);
        continue;
      }
      const geo = geometrie(entree.width, entree.height);
      let fileSize = 0;
      try {
        fileSize = fs.statSync(path.join(RACINE_PUBLIC, `images/${entree.slug}.webp`)).size;
      } catch {
        /* hors conteneur : taille inconnue */
      }
      await db.imageAsset.create({
        data: {
          slug: entree.slug,
          filePath: `images/${entree.slug}.webp`,
          thumbnailPath: cheminSiPresent(`images/${entree.slug}-thumb.webp`),
          avifPath: `images/${entree.slug}.avif`,
          fileFormat: "webp",
          fileSize,
          width: entree.width,
          height: entree.height,
          orientation: geo.orientation,
          aspectRatio: geo.aspectRatio,
          keywordsPrimary: f.keywordsPrimary || null,
          keywordsSecondary: f.keywordsSecondary || null,
          licenseType: "cc-by-4.0",
          licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
          copyrightHolder: entree.copyright,
          // Image générée : pas de photographe. Le crédit passe par copyrightHolder.
          photographerName: null,
          sourceType: "imported",
          aiModel: null,
          isAiGenerated: true,
          isActive: true,
          publishedAt: new Date(),
          isFeatured: false,
          module: entree.module,
          subModule: entree.subModule || null,
          targetCity: entree.villeSlug || null,
          requiresHumanReview: false,
          watermarkEnabled: false,
          seoScore: 0,
          targetCountries: ["FR", "BE", "CH", "LU"],
          targetLanguages: ["fr"],
          // Image et fiche dans UNE transaction : jamais d'image sans metaTitle.
          translations: { create: traduction },
        },
      });
      bilan.crees++;
      journal.log(`  ✓ [${entree.module}] ${entree.slug} (créée)`);
    } catch (err) {
      journal.error(`  ✗ [${entree.module}] ${entree.slug}: ${err.message}`);
      bilan.erreurs++;
    }
  }
  return bilan;
}

async function main() {
  const { PrismaClient } = require("/app/prisma/generated/client");
  const prisma = new PrismaClient();
  try {
    await seed(prisma, lirePortee(), { aBlanc: lireABlanc() });
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * Portée du semis : « toutes » (défaut, comportement historique) ou
 * « nouvelles-seulement » ou « maj-textes-lots » (voir plus haut : textes seuls des 68 fiches des lots). « nouvelles-seulement » (les fiches des lots — Williams et les 4 lots supplémentaires —, en création seule : les 133 anciennes
 * images ne sont ni lues en écriture, ni upsertées — leur bloc update remettrait
 * isPublished à true et réécrirait des chemins). Toute autre valeur est refusée.
 */
const PORTEES = ["toutes", "nouvelles-seulement", "maj-textes-lots"];

function lirePortee(env = process.env, argv = process.argv) {
  const arg = argv.find((a) => a.startsWith("--portee="));
  const valeur = (arg ? arg.slice("--portee=".length) : env.SEED_PORTEE) || "toutes";
  if (!PORTEES.includes(valeur)) {
    throw new Error(`portée inconnue : « ${valeur} » (${PORTEES.join(" | ")})`);
  }
  return valeur;
}

/** Mode à blanc : `--a-blanc` ou SEED_A_BLANC=true. Ne sert qu'à la portée « maj-textes-lots ». */
function lireABlanc(env = process.env, argv = process.argv) {
  return argv.includes("--a-blanc") || env.SEED_A_BLANC === "true";
}

async function seed(prisma, portee = "toutes", { aBlanc = false } = {}) {
  console.log("🌱 Axion-IA Image Bank — Seeder CJS 133 images\n");
  if (portee === "maj-textes-lots") return seedMajTextesLots(prisma, aBlanc);
  let upserted = 0,
    errors = 0;
  const entrees = portee === "nouvelles-seulement" ? [] : IMAGE_ENTRIES;
  if (portee === "nouvelles-seulement") {
    console.log("↪ Portée « nouvelles-seulement » : les anciennes images ne sont pas touchées.");
  }

  for (const entry of entrees) {
    const imageType = detectType(entry.slug);
    const dims = DIMENSIONS[imageType];
    const isLogo = entry.module === "logo";
    const isAiGenerated = entry.isAiGenerated === true; // false par défaut — images importées par Will, pas IA-générées
    const sourceType = entry.sourceType || (isLogo ? "original" : "imported");

    try {
      const asset = await prisma.imageAsset.upsert({
        where: { slug: entry.slug },
        create: {
          slug: entry.slug,
          filePath: `images/${entry.slug}.webp`,
          thumbnailPath: cheminSiPresent(`images/${entry.slug}-thumb.webp`),
          avifPath: `images/${entry.slug}.avif`,
          fileFormat: "webp",
          fileSize: 0,
          width: dims.width,
          height: dims.height,
          orientation: dims.orientation,
          aspectRatio: dims.aspectRatio,
          keywordsPrimary: entry.keywordsPrimary || null,
          licenseType: "cc-by-4.0",
          licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
          copyrightHolder: "Axion-IA",
          sourceType,
          aiModel: null,
          isAiGenerated,
          isActive: true,
          publishedAt: new Date(),
          isFeatured: false,
          module: entry.module,
          subModule: entry.subModule || null,
          targetCity: entry.targetCity || null,
          geoPosition: entry.geoPosition || null,
          geoPlacename: entry.geoPlacename || null,
          targetFormat: entry.targetFormat || null,
          requiresHumanReview: false,
          watermarkEnabled: false,
          seoScore: 0,
          targetCountries: ["FR", "BE", "CH", "LU"],
          targetLanguages: ["fr"],
        },
        update: {
          filePath: `images/${entry.slug}.webp`,
          thumbnailPath: cheminSiPresent(`images/${entry.slug}-thumb.webp`),
          avifPath: `images/${entry.slug}.avif`,
          keywordsPrimary: entry.keywordsPrimary || null,
          module: entry.module,
          subModule: entry.subModule || null,
          targetCity: entry.targetCity || null,
          geoPosition: entry.geoPosition || null,
          geoPlacename: entry.geoPlacename || null,
        },
      });

      const titleFr = `Axion-IA — ${slugToTitle(entry.slug)}`;
      const labelFr = MODULE_LABELS[entry.module] || "Axion-IA";

      await prisma.imageAssetTranslation.upsert({
        where: { imageId_languageCode: { imageId: asset.id, languageCode: "fr" } },
        create: {
          imageId: asset.id,
          languageCode: "fr",
          slug: entry.slug,
          title: titleFr,
          alt: titleFr,
          caption: `${labelFr} — ${slugToTitle(entry.slug)}`,
          isPublished: true,
          publishedAt: new Date(),
        },
        // 🔴 GEO-089 — NE JAMAIS remettre ici `title`, `alt`, `caption` ni
        // `publishedAt`. Ils sont dans `create` uniquement, et c'est délibéré.
        //
        // Ce bloc les contenait. Comme le seed se déclenche sur le
        // `workflow_run` du déploiement, **chaque mise en production écrasait
        // les textes enrichis** — ceux qui décrivent réellement l'image — par la
        // dérivation mécanique du slug ci-dessus, identique pour toutes. C'est
        // pourquoi il ne faut pas relancer l'enrichissement avant ce correctif :
        // le travail serait reperdu au déploiement suivant.
        //
        // `publishedAt` avait un effet distinct : le remettre à `new Date()` à
        // chaque passage faisait bouger la date de publication de TOUTES les
        // images, donc les `lastmod` des sitemaps images — un signal de
        // fraîcheur mensonger envoyé aux moteurs.
        //
        // ⚠️ Ne les réintroduisez pas « pour que le seed soit vraiment
        // idempotent » : c'est exactement le raisonnement qui a produit le
        // défaut. Le seed garantit qu'une entrée EXISTE ; il n'est pas
        // propriétaire de son contenu éditorial.
        // Garde : `tests/unit/seo/seed-images-nepas-ecraser.spec.ts`.
        update: {
          slug: entry.slug,
          isPublished: true,
        },
      });

      process.stdout.write(`  ✓ [${entry.module}] ${entry.slug}\n`);
      upserted++;
    } catch (err) {
      process.stderr.write(`  ✗ [${entry.module}] ${entry.slug}: ${err.message}\n`);
      errors++;
    }
  }

  console.log(`\n── Récap : ${upserted} upserted, ${errors} erreurs ──`);

  console.log("\n🌱 Lots de fiches : Williams + 4 lots supplémentaires (création seule)");
  const bilan = await semerFiches(prisma, lireToutesLesFiches());
  console.log(
    `── Lot : ${bilan.crees} créées, ${bilan.ignores} déjà présentes, ${bilan.attente} en attente, ${bilan.erreurs} erreurs ──`,
  );
  errors += bilan.erreurs;
  if (errors > 0) process.exit(1);
}

/** Portée « maj-textes-lots » : aucune ancienne image, aucune création, textes seuls. */
async function seedMajTextesLots(prisma, aBlanc) {
  console.log(
    `↪ Portée « maj-textes-lots »${aBlanc ? " (À BLANC : aucune écriture)" : ""} : textes des fiches des lots seulement ; anciennes images et autres champs intacts.`,
  );
  const fiches = lireFichesDesLots();
  console.log(`Avant : ${fiches.length} fiche(s) des lots lues dans le dépôt.`);
  const bilan = await majTextesLots(prisma, fiches, { aBlanc });
  console.log(
    `── Avant : ${bilan.aModifier} fiche(s) à mettre à jour sur ${bilan.total} (${bilan.inchangees} déjà à jour, ${bilan.absentes} absentes en base) ──`,
  );
  console.log(
    `── Après : ${bilan.modifiees} fiche(s) modifiée(s)${aBlanc ? " (à blanc : 0 écriture)" : ""}, ${bilan.restantes} écart(s) restant(s), ${bilan.erreurs} erreur(s) ──`,
  );
  if (bilan.erreurs > 0 || bilan.restantes > 0) process.exit(1);
}

module.exports = {
  geometrie,
  majTextesLots,
  ecartsDeTextes,
  lireFichesDesLots,
  lireABlanc,
  PORTEES,
  semerFiches,
  lireFiches,
  lireToutesLesFiches,
  LOTS_SUPPLEMENTAIRES,
  lirePortee,
  seed,
};

if (require.main === module) {
  main().catch((e) => {
    console.error("Erreur fatale :", e);
    process.exit(1);
  });
}
