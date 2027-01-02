/**
 * Semis de la banque d'images (CommonJS, node pur, zéro tsx).
 *
 *   node /tmp/seed-images.cjs --a-blanc                 # essai : rien n'est écrit
 *   node /tmp/seed-images.cjs                           # portée « nouvelles-seulement »
 *   node /tmp/seed-images.cjs --portee=toutes           # + les 133 anciennes images absentes
 *   node /tmp/seed-images.cjs --portee=maj-textes-lots  # textes seuls des fiches des lots
 *   node /tmp/seed-images.cjs --portee=nouvelles-seulement --plafond=40 [--a-blanc]
 *                                                       # import automatique, voir semerNouvellesControle
 *
 * Création SEULE (« nouvelles-seulement » et « toutes ») : une image déjà en base n'est
 * JAMAIS réécrite, donc un 2e passage n'écrit rien. Dimensions, taille et `fileHash` sont
 * lus dans le fichier. Une image déjà en base se corrige avec
 * `scripts/image-bank/corriger-dimensions.cjs`.
 */
"use strict";

// Le client Prisma n'est chargé qu'à l'exécution (`main`) : le module peut ainsi
// être importé par les tests Vitest, sans conteneur ni base.

// ─── GEO-093 — ne jamais déclarer une miniature qui n'existe pas ─────────────
//
// Mesuré le 2026-08-16 : sur les 133 images seedées, **72 n'avaient pas de fichier
// `-thumb.webp`**. Le seed écrivait pourtant `thumbnailPath` pour toutes → 72
// URLs de miniature en 404, servies aux visiteurs et aux crawlers.
//
// 🔑 Déclarer une URL morte est PIRE que ne rien déclarer : la colonne est
// nullable, et tous les consommateurs savent retomber sur `filePath` — qui,
// lui, existe pour les 133 (vérifié). Un `null` honnête affiche l'image ; un
// chemin qui ment affiche un trou.
//
// Les 72 vignettes ont été produites depuis (400 px de large, WebP qualité 75) :
// `tests/unit/seo/seed-images-fichiers.spec.ts` exige les 3 fichiers de chaque image.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

/** Racine des fichiers publics : le conteneur (Next standalone), sinon le dépôt. */
const RACINE_PUBLIC =
  process.env.SEED_PUBLIC_DIR ||
  ["/app/public", path.join(__dirname, "..", "public")].find((d) => fs.existsSync(d)) ||
  "/app/public";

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

/** Largeur et hauteur écrites dans l'en-tête d'un WebP (VP8, VP8L ou VP8X). Lève sinon. */
function lireDimensionsWebp(octets) {
  const mot = (debut) => octets.toString("latin1", debut, debut + 4);
  if (octets.length < 30 || mot(0) !== "RIFF" || mot(8) !== "WEBP") {
    throw new Error("fichier WebP illisible");
  }
  const type = mot(12);
  if (type === "VP8X") {
    return { width: 1 + octets.readUIntLE(24, 3), height: 1 + octets.readUIntLE(27, 3) };
  }
  if (type === "VP8L" && octets[20] === 0x2f) {
    const bits = octets.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
  }
  if (type === "VP8 " && octets.readUIntBE(23, 3) === 0x9d012a) {
    return { width: octets.readUInt16LE(26) & 0x3fff, height: octets.readUInt16LE(28) & 0x3fff };
  }
  throw new Error("fichier WebP illisible");
}

/**
 * Ce que le fichier dit de lui-même : dimensions, orientation, ratio, taille, SHA-256.
 * `null` si le fichier est absent ; lève s'il est illisible.
 */
function faitsDuFichier(relatif, racine = RACINE_PUBLIC) {
  const chemin = path.join(racine, relatif);
  if (!fs.existsSync(chemin)) return null;
  const octets = fs.readFileSync(chemin);
  const { width, height } = lireDimensionsWebp(octets);
  return {
    width,
    height,
    ...geometrie(width, height),
    fileSize: octets.length,
    fileHash: createHash("sha256").update(octets).digest("hex"),
  };
}

/** Les 3 fichiers d'une image. */
const fichiersDe = (slug) => [
  `images/${slug}.webp`,
  `images/${slug}.avif`,
  `images/${slug}-thumb.webp`,
];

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
    keywordsPrimary: "audit IA TPE PME",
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
    keywordsPrimary: "formation acculturation IA TPE PME 2026",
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
// Contrat de ce lot (création seule, comme les 133 images ci-dessus depuis le 2026-12-22) :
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
// `facultatif` : lot déclaré avant la fusion de ses fiches (PR #4506). Son absence n'est une
// erreur pour aucune portée ; présent, il suit les mêmes règles que les autres. À retirer
// une fois #4506 fusionnée.
const LOTS_SUPPLEMENTAIRES = [
  { dossier: "banque-2026-12", nom: "fiches-banque-2026-12.json" },
  { dossier: "banque-transfo-2026-12", nom: "fiches-transfo-2026-12.json" },
  { dossier: "banque-archi-2026-12", nom: "fiches-archi-2026-12.json" },
  { dossier: "banque-services-2026-12", nom: "fiches-services-2026-12.json" },
  { dossier: "banque-2027-01", nom: "fiches-banque-2027-01.json" },
  {
    dossier: "banque-cas-logos-2026-12",
    nom: "fiches-cas-logos-2026-12.json",
    facultatif: true,
  },
];

/**
 * Les ANCIENNES fiches (textes repris fiche par fiche le 2026-12-22) : lues par la seule portée
 * « maj-textes-lots », JAMAIS par la création (elles ne sont donc pas dans LOTS_SUPPLEMENTAIRES).
 * Le fichier est dans `private/`, la partie du dépôt que l'image Docker embarque : aucune copie à
 * ajouter au workflow, mais il faut une mise en ligne avant le passage (absent = refus de tout).
 * Il est produit par `scripts/image-bank/anciennes-fiches.cjs`. Les 13 fiches du fondateur y sont
 * (textes seuls) ; les images cachées en sont exclues. Garde : `src/server/image-bank/__tests__/seed-images-anciennes-fiches.spec.ts`.
 */
const LOT_ANCIENNES = "anciennes-fiches";
const FICHIER_ANCIENNES = path.join("image-bank", "anciennes-fiches.json");

function lireLotAnciennes() {
  const chemin = [
    path.join("/app/private", FICHIER_ANCIENNES), // conteneur
    path.join(__dirname, "..", "private", FICHIER_ANCIENNES), // dépôt
  ].find((c) => fs.existsSync(c));
  return {
    nom: LOT_ANCIENNES,
    fiches: chemin ? JSON.parse(fs.readFileSync(chemin, "utf8")) : null,
  };
}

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
 * Les fiches des lots supplémentaires SEULEMENT (pas Williams), pour la portée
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

/**
 * Les lots puis les anciennes fiches, un par un, pour valider chacun AVANT toute écriture :
 * `fiches` vaut `null` si le lot est absent (un lot `facultatif` absent n'est pas rendu).
 * Un JSON illisible lève (rien n'est écrit). SEED_FICHES_FILE = un
 * seul lot (tests).
 */
function lireLotsDesLots() {
  if (process.env.SEED_FICHES_FILE) {
    return [{ nom: "SEED_FICHES_FILE", fiches: lireFiches() }];
  }
  const lots = LOTS_SUPPLEMENTAIRES.flatMap((lot) => {
    for (const chemin of [
      path.join(__dirname, lot.nom), // conteneur : à côté du script (/tmp)
      path.join(__dirname, "..", "docs", "image-bank", lot.dossier, "fiches.json"), // dépôt
    ]) {
      if (fs.existsSync(chemin)) {
        return [{ nom: lot.dossier, fiches: JSON.parse(fs.readFileSync(chemin, "utf8")) }];
      }
    }
    return lot.facultatif ? [] : [{ nom: lot.dossier, fiches: null }];
  });
  return [...lots, lireLotAnciennes()];
}

// ─── Portée « maj-textes-lots » : mise à jour CIBLÉE des textes des fiches des lots ───
//
// Les 68 fiches des 4 lots sont créées en base par `semerFiches` (création seule : une
// fiche existante n'est jamais modifiée). Quand les textes du dépôt sont corrigés, cette
// portée les reporte en base, et RIEN D'AUTRE :
//  - seulement les slugs des lots et des anciennes fiches reprises (`LOT_ANCIENNES`), dont
//    celles du fondateur ;
//  - seulement les champs de texte : titre, titre et description méta, titre et description
//    OpenGraph, titre d'intégration, alt, légende, résumé, description, FAQ (traduction fr),
//    mots-clés (image) ; `updatedAt` de l'image est touché si seule la traduction change ;
//  - rien n'est créé : une image ou une traduction fr absente est ignorée ;
//  - ni `isPublished`, ni `isActive`, ni dimensions, ni chemins, ni licence, ni liens ;
//  - une fiche CACHÉE (image inactive ou supprimée, traduction non publiée, slug de
//    `images-masquees.ts`) est sautée et comptée à part ;
//  - TOUS les lots sont validés avant la première lecture en base, et le moindre défaut
//    refuse tout (lot absent ou vide, slug, champ vide ou de mauvais type, longueur de
//    colonne, forme de la FAQ) : jamais de `null` ni de vide écrit ;
//  - une fiche déjà identique n'est pas réécrite (donc `updatedAt` ne bouge pas) ;
//  - mode à blanc (`--a-blanc` ou SEED_A_BLANC=true) : affiche avant → après de chaque
//    champ, n'écrit rien ;
//  - les valeurs d'AVANT sont écrites dans un fichier JSON (SEED_SAUVEGARDE, défaut
//    /tmp/sauvegarde-maj-textes-lots.json) avant toute écriture ; `--sauvegarde-seule`
//    n'écrit que ce fichier (le workflow le publie en artefact, puis lance l'écriture) ;
//  - toutes les écritures tiennent dans UNE transaction, relue avant validation ;
//  - un texte RETOUCHÉ À LA MAIN n'est jamais écrasé : si un champ à changer porte en base
//    une valeur que le dépôt n'a jamais écrite (`anciens-textes.json`), la fiche entière est
//    sautée et comptée à part ;
//  - verrou sur `updatedAt` de l'image et de la traduction : une ligne modifiée entre la
//    lecture et l'écriture annule tout ;
//  - retour arrière : `--portee=maj-textes-lots --retablir=<sauvegarde.json>` (essai avec
//    `--a-blanc`), voir `retablirTextesLots` ; dans le workflow : champ `retablir_run` ;
//  - les lignes ✋ ∅ … du journal sont lues par `scripts/image-bank/resumer-sautees.mjs`
//    (avertissements et résumé du run).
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
/** Champ texte → longueur maximale de la colonne (`null` : texte libre). */
const COLONNES_TEXTE = {
  title: 255,
  alt: 255,
  caption: 500,
  description: null,
  aiSummary: null,
  metaTitle: 255,
  metaDescription: 255,
  ogTitle: 255,
  ogDescription: 255,
  embedTitle: 255,
  keywordsPrimary: 255,
};
const SAUVEGARDE_DEFAUT = "/tmp/sauvegarde-maj-textes-lots.json";

const estTexteNonVide = (v) => typeof v === "string" && v.trim() !== "";

/** Refus du passage entier : `defauts` liste tout ce qui est faux. */
class RefusLots extends Error {
  constructor(defauts) {
    super(`REFUS (${defauts.length} défaut(s), rien n'est écrit) :\n  - ${defauts.join("\n  - ")}`);
    this.name = "RefusLots";
    this.defauts = defauts;
  }
}

/**
 * Tous les défauts des lots, sans en écarter un seul. `lots` : sortie de `lireLotsDesLots`
 * (contrôle lot absent / vide) ; absent = on ne contrôle que les fiches.
 */
function defautsDesLots(fiches, lots) {
  const defauts = [];
  for (const lot of lots ?? []) {
    if (lot.fiches === null) defauts.push(`lot « ${lot.nom} » absent`);
    else if (!Array.isArray(lot.fiches) || lot.fiches.length === 0) {
      defauts.push(`lot « ${lot.nom} » vide`);
    }
  }
  if (!Array.isArray(fiches) || fiches.length === 0) {
    defauts.push("aucune fiche à traiter");
    return defauts;
  }
  const vus = new Set();
  fiches.forEach((e, i) => {
    const slug = e && estTexteNonVide(e.slug) ? e.slug : null;
    const nom = slug ?? `fiche n°${i + 1}`;
    if (!slug) defauts.push(`${nom} : slug manquant`);
    else if (vus.has(slug)) defauts.push(`${nom} : slug en double`);
    else vus.add(slug);
    const f = e ? e.fiche : null;
    if (!f || typeof f !== "object" || Array.isArray(f)) {
      defauts.push(`${nom} : objet « fiche » manquant`);
      return;
    }
    for (const [champ, max] of Object.entries(COLONNES_TEXTE)) {
      const v = f[champ];
      if (!estTexteNonVide(v)) defauts.push(`${nom} : « ${champ} » vide, absent ou pas un texte`);
      else if (max && [...v].length > max) {
        defauts.push(`${nom} : « ${champ} » trop long (${[...v].length} > ${max})`);
      }
    }
    if (
      !Array.isArray(f.keywordsSecondary) ||
      f.keywordsSecondary.length === 0 ||
      !f.keywordsSecondary.every(estTexteNonVide)
    ) {
      defauts.push(`${nom} : « keywordsSecondary » doit être une liste de textes non vides`);
    }
    const faqOk =
      Array.isArray(f.faq) &&
      f.faq.length > 0 &&
      f.faq.every(
        (q) =>
          q !== null &&
          typeof q === "object" &&
          Object.keys(q).sort().join(",") === "question,reponse" &&
          estTexteNonVide(q.question) &&
          estTexteNonVide(q.reponse),
      );
    if (!faqOk)
      defauts.push(`${nom} : « faq » doit être une liste non vide de {question, reponse}`);
  });
  return defauts;
}

/**
 * Slugs des images CACHÉES de `src/content/galerie/images-masquees.ts`, lus dans le
 * fichier (le workflow le copie à côté du script ; docs/ et src/ ne sont pas dans l'image).
 * Fichier absent ou sans slug : refus (on ne sait pas ce qu'il faut épargner).
 */
function lireSlugsMasques() {
  for (const chemin of [
    path.join(__dirname, "images-masquees.ts"), // conteneur : à côté du script (/tmp)
    path.join(__dirname, "..", "src", "content", "galerie", "images-masquees.ts"), // dépôt
  ]) {
    if (!fs.existsSync(chemin)) continue;
    const source = fs.readFileSync(chemin, "utf8");
    const prefixe = (/const A = "([^"]*)"/.exec(source) || [])[1] ?? "";
    const slugs = [...source.matchAll(/^\s*slug:\s*(?:`([^`]+)`|"([^"]+)")/gm)].map((m) =>
      (m[1] ?? m[2]).split("$" + "{A}").join(prefixe),
    );
    if (slugs.length === 0) throw new RefusLots(["liste des images masquées illisible (0 slug)"]);
    return new Set(slugs);
  }
  throw new RefusLots(["liste des images masquées introuvable (images-masquees.ts)"]);
}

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

/** Empreinte courte d'une valeur de champ (`undefined` et `null` : même empreinte). */
const empreinteTexte = (valeur) =>
  createHash("sha256").update(canonique(valeur)).digest("hex").slice(0, 16);

/**
 * Empreintes de tous les textes que le dépôt a portés, par slug puis par champ. Fichier tenu
 * par `scripts/image-bank/anciens-textes.cjs`. Absent ou illisible : refus (on ne saurait pas
 * reconnaître une retouche). SEED_ANCIENS_TEXTES = un autre fichier (tests).
 */
function lireAnciensTextes() {
  const chemin = [
    process.env.SEED_ANCIENS_TEXTES,
    path.join(__dirname, "anciens-textes.json"), // conteneur : à côté du script (/tmp)
    path.join(__dirname, "..", "docs", "image-bank", "anciens-textes.json"), // dépôt
  ].find((c) => c && fs.existsSync(c));
  if (!chemin) throw new RefusLots(["liste des anciens textes introuvable (anciens-textes.json)"]);
  let anciens;
  try {
    anciens = JSON.parse(fs.readFileSync(chemin, "utf8"));
  } catch (err) {
    throw new RefusLots([`liste des anciens textes illisible : ${err.message}`]);
  }
  if (!anciens || typeof anciens !== "object" || Object.keys(anciens).length === 0) {
    throw new RefusLots(["liste des anciens textes vide"]);
  }
  return anciens;
}

/** Champs à changer dont la valeur en base n'est pas un ancien texte du dépôt. */
function champsRetouches(anciens, slug, avant) {
  return Object.entries({ ...avant.image, ...avant.traduction })
    .filter(([champ, v]) => !(anciens[slug]?.[champ] ?? []).includes(empreinteTexte(v)))
    .map(([champ]) => champ);
}

/**
 * Ce que la fiche du dépôt change dans la ligne lue en base : { image, traduction }.
 * La fiche est supposée validée (`defautsDesLots`) : jamais de `null` ni de vide écrit.
 */
function ecartsDeTextes(entree, image, traduction) {
  const voulu = entree.fiche;
  const ecart = (champs, ligne) => {
    const diff = {};
    for (const c of champs) {
      if (canonique(voulu[c]) !== canonique(ligne[c])) diff[c] = voulu[c];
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
    select: {
      id: true,
      updatedAt: true,
      keywordsPrimary: true,
      keywordsSecondary: true,
      isActive: true,
      deletedAt: true,
    },
  });
  if (!image) return null;
  const traduction = await db.imageAssetTranslation.findUnique({
    where: { imageId_languageCode: { imageId: image.id, languageCode: "fr" } },
    select: {
      id: true,
      updatedAt: true,
      isPublished: true,
      slug: true,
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

/** Fiche cachée : image inactive ou supprimée, traduction non publiée, ou slug masqué. */
function estCachee(slug, lignes, masquees) {
  return (
    masquees.has(slug) ||
    masquees.has(lignes.traduction.slug) || // slug public renommé (G9-3), slug d'image inchangé
    lignes.image.isActive !== true ||
    (lignes.image.deletedAt !== null && lignes.image.deletedAt !== undefined) ||
    lignes.traduction.isPublished !== true
  );
}

const montrer = (v) => JSON.stringify(v ?? null);

/** Les valeurs d'avant des seuls champs qui changent. */
const valeursAvant = (ligne, diff) =>
  Object.fromEntries(Object.keys(diff).map((c) => [c, ligne[c] ?? null]));

/** Une écriture qui ne trouve plus sa ligne telle que lue lève : la transaction est annulée. */
async function ecrireVerrouillee(table, slug, quoi, requete) {
  const { count } = await table.updateMany(requete);
  if (count !== 1) throw new Error(`${quoi} modifiée entre-temps : ${slug}`);
}

/**
 * Reporte en base les textes des fiches des lots. `aBlanc` : aucune écriture.
 * `lots` : lots lus un à un (contrôle absent / vide). `sauvegardeSeule` : écrit le fichier
 * des valeurs d'avant puis s'arrête. Lève `RefusLots` au moindre défaut des lots.
 * `anciens` : empreintes des anciens textes du dépôt (défaut : `lireAnciensTextes`).
 * Rend { total, lues, absentes, cachees, retouchees, aModifier, modifiees, inchangees, restantes, erreurs }.
 */
async function majTextesLots(
  db,
  fiches,
  {
    aBlanc = false,
    journal = console,
    lots,
    masquees,
    anciens,
    sauvegarde = SAUVEGARDE_DEFAUT,
    sauvegardeSeule = false,
    maintenant = () => new Date(),
  } = {},
) {
  // 1. Tout valider AVANT la première lecture, a fortiori la première écriture.
  const defauts = defautsDesLots(fiches, lots);
  if (defauts.length > 0) throw new RefusLots(defauts);
  const aEcrire = !aBlanc && !sauvegardeSeule;
  if (aEcrire && typeof db.$transaction !== "function") {
    throw new RefusLots(["client sans $transaction : écriture refusée"]);
  }
  const caches = masquees ?? lireSlugsMasques();
  const connus = anciens ?? lireAnciensTextes();

  const bilan = {
    total: fiches.length,
    lues: 0,
    absentes: 0,
    cachees: 0,
    retouchees: 0,
    aModifier: 0,
    modifiees: 0,
    inchangees: 0,
    restantes: 0,
    erreurs: 0,
  };

  // 2. Lecture seule : ce qui changerait, avec les valeurs d'avant.
  const plan = [];
  for (const entree of fiches) {
    try {
      const lignes = await lireLignes(db, entree.slug);
      if (!lignes) {
        bilan.absentes++;
        journal.log(`  … [${entree.module}] ${entree.slug} (absente en base : rien créé)`);
        continue;
      }
      bilan.lues++;
      if (estCachee(entree.slug, lignes, caches)) {
        bilan.cachees++;
        journal.log(`  ∅ [${entree.module}] ${entree.slug} (cachée : ignorée)`);
        continue;
      }
      const ecarts = ecartsDeTextes(entree, lignes.image, lignes.traduction);
      if (Object.keys(ecarts.image).length + Object.keys(ecarts.traduction).length === 0) {
        bilan.inchangees++;
        continue;
      }
      const avant = {
        image: valeursAvant(lignes.image, ecarts.image),
        traduction: valeursAvant(lignes.traduction, ecarts.traduction),
      };
      const retouches = champsRetouches(connus, entree.slug, avant);
      if (retouches.length > 0) {
        bilan.retouchees++;
        journal.log(
          `  ✋ [${entree.module}] ${entree.slug} (retouchée à la main, sautée : ${retouches.join(", ")})`,
        );
        continue;
      }
      bilan.aModifier++;
      plan.push({
        entree,
        imageId: lignes.image.id,
        traductionId: lignes.traduction.id,
        lueLe: { image: lignes.image.updatedAt, traduction: lignes.traduction.updatedAt },
        ecarts,
        avant,
      });
    } catch (err) {
      journal.error(`  ✗ [${entree.module}] ${entree.slug}: ${err.message}`);
      bilan.erreurs++;
    }
  }

  // 3. Avant → après de chaque champ de chaque fiche.
  for (const p of plan) {
    journal.log(`  ~ [${p.entree.module}] ${p.entree.slug}`);
    for (const t of ["image", "traduction"]) {
      for (const [champ, apres] of Object.entries(p.ecarts[t])) {
        journal.log(`      ${champ} : ${montrer(p.avant[t][champ])} → ${montrer(apres)}`);
      }
    }
  }
  if (aBlanc || bilan.erreurs > 0) return bilan; // une lecture en erreur interdit d'écrire

  // 4. Sauvegarde des valeurs d'avant, relue, AVANT toute écriture. `ecritLe` : la date que
  // l'écriture posera ; `null` si on ne fait que sauvegarder (le retour arrière garde alors
  // la date de la ligne, faute de savoir si elle a bougé depuis).
  const ecritLe = maintenant();
  if (plan.length > 0 || sauvegardeSeule) {
    const contenu = {
      version: 1,
      date: ecritLe.toISOString(),
      portee: "maj-textes-lots",
      ecritLe: aEcrire ? ecritLe.toISOString() : null,
      fiches: plan.map((p) => ({
        slug: p.entree.slug,
        imageId: p.imageId,
        traductionId: p.traductionId,
        updatedAt: p.lueLe,
        avant: p.avant,
        apres: p.ecarts,
      })),
    };
    fs.writeFileSync(sauvegarde, JSON.stringify(contenu, null, 2));
    const relue = JSON.parse(fs.readFileSync(sauvegarde, "utf8"));
    if (!Array.isArray(relue.fiches) || relue.fiches.length !== plan.length) {
      throw new RefusLots(["sauvegarde des valeurs d'avant illisible : aucune écriture"]);
    }
    journal.log(`  💾 valeurs d'avant de ${plan.length} fiche(s) : ${sauvegarde}`);
  }
  if (sauvegardeSeule || plan.length === 0) return bilan;

  // 5. Écritures : UNE transaction, relue avant validation (sinon retour arrière complet).
  try {
    await db.$transaction(
      async (tx) => {
        for (const p of plan) {
          // La date de la page, du JSON-LD et du plan d'images lit `ImageAsset.updatedAt`.
          // Verrou : ni l'image ni la traduction n'ont bougé depuis la lecture.
          await ecrireVerrouillee(tx.imageAsset, p.entree.slug, "image", {
            where: { id: p.imageId, updatedAt: p.lueLe.image },
            data: { ...p.ecarts.image, updatedAt: ecritLe },
          });
          if (Object.keys(p.ecarts.traduction).length > 0) {
            await ecrireVerrouillee(tx.imageAssetTranslation, p.entree.slug, "traduction", {
              where: { id: p.traductionId, updatedAt: p.lueLe.traduction },
              data: { ...p.ecarts.traduction, updatedAt: ecritLe },
            });
          }
          const apres = await lireLignes(tx, p.entree.slug);
          const reste = apres ? ecartsDeTextes(p.entree, apres.image, apres.traduction) : null;
          if (
            !reste ||
            Object.keys(reste.image).length + Object.keys(reste.traduction).length > 0
          ) {
            bilan.restantes++;
            throw new Error(`écart restant après écriture : ${p.entree.slug}`);
          }
        }
      },
      { timeout: 120000, maxWait: 30000 },
    );
    bilan.modifiees = plan.length;
    journal.log(`  ✓ ${plan.length} fiche(s) mises à jour dans une transaction`);
  } catch (err) {
    journal.error(`  ✗ transaction annulée, rien n'est écrit : ${err.message}`);
    bilan.erreurs++;
  }
  return bilan;
}

/** Lit et contrôle une sauvegarde de `majTextesLots` : seuls les champs de texte sont permis. */
function lireSauvegardeTextes(fichier) {
  const s = JSON.parse(fs.readFileSync(fichier, "utf8"));
  if (s?.portee !== "maj-textes-lots" || !Array.isArray(s.fiches) || s.fiches.length === 0) {
    throw new RefusLots([`sauvegarde invalide ou vide : ${fichier}`]);
  }
  const permis = { image: CHAMPS_TEXTE_IMAGE, traduction: CHAMPS_TEXTE_TRADUCTION };
  const defauts = [];
  for (const f of s.fiches) {
    const ok = Object.entries(permis).every(([t, champs]) => {
      const avant = Object.keys(f?.avant?.[t] ?? { "?": 1 });
      const apres = f?.apres?.[t] ?? {};
      return (
        f?.updatedAt?.[t] &&
        avant.length === Object.keys(apres).length &&
        avant.every((c) => champs.includes(c) && c in apres)
      );
    });
    if (!ok || !f.slug || !f.imageId || !f.traductionId) {
      defauts.push(`sauvegarde invalide : ${f?.slug ?? "fiche sans slug"}`);
    }
  }
  if (defauts.length > 0) throw new RefusLots(defauts);
  return s;
}

/**
 * Retour arrière de « maj-textes-lots » : remet les textes d'avant de la sauvegarde.
 *  - une fiche dont un seul de ces textes n'est plus celui que la portée a écrit est sautée
 *    en entier et comptée « retouchée à la main » ;
 *  - l'ancienne date n'est remise que si la ligne n'a pas bougé depuis l'écriture ; sinon la
 *    date actuelle est gardée ;
 *  - même verrou et même transaction unique que l'aller ; un 2e passage n'écrit rien.
 * `nullJson` : valeur Prisma d'un JSON vide (`Prisma.DbNull`), un `null` nu étant refusé.
 * Rend { total, aRetablir, retablies, dejaRetablies, retouchees, absentes, erreurs }.
 */
async function retablirTextesLots(
  db,
  fichier,
  { aBlanc = false, journal = console, nullJson = null } = {},
) {
  const { fiches, ecritLe } = lireSauvegardeTextes(fichier);
  if (!aBlanc && typeof db.$transaction !== "function") {
    throw new RefusLots(["client sans $transaction : écriture refusée"]);
  }
  const bilan = {
    total: fiches.length,
    aRetablir: 0,
    retablies: 0,
    dejaRetablies: 0,
    retouchees: 0,
    absentes: 0,
    erreurs: 0,
  };
  const TABLES = ["image", "traduction"];
  const porte = (ligne, valeurs) =>
    Object.entries(valeurs).every(([c, v]) => canonique(ligne[c]) === canonique(v));
  const plan = [];
  for (const f of fiches) {
    const lignes = await lireLignes(db, f.slug);
    if (!lignes || lignes.image.id !== f.imageId || lignes.traduction.id !== f.traductionId) {
      bilan.absentes++;
      journal.log(`  … ${f.slug} (absente en base : rien créé)`);
    } else if (TABLES.every((t) => porte(lignes[t], f.avant[t]))) {
      bilan.dejaRetablies++;
    } else if (!TABLES.every((t) => porte(lignes[t], f.apres[t]))) {
      bilan.retouchees++;
      journal.log(`  ✋ ${f.slug} (retouchée à la main depuis, sautée)`);
    } else {
      bilan.aRetablir++;
      plan.push({ f, lignes });
      const champs = TABLES.flatMap((t) => Object.keys(f.avant[t]));
      journal.log(`  ↩ ${f.slug} : ${champs.join(", ")}`);
    }
  }
  if (aBlanc || plan.length === 0) return bilan;

  const donnees = (f, t, ligne) => ({
    ...Object.fromEntries(
      Object.entries(f.avant[t]).map(([c, v]) => [
        c,
        v === null && (c === "faq" || c === "keywordsSecondary") ? nullJson : v,
      ]),
    ),
    updatedAt:
      ecritLe && ligne.updatedAt.getTime() === new Date(ecritLe).getTime()
        ? new Date(f.updatedAt[t])
        : ligne.updatedAt,
  });
  try {
    await db.$transaction(
      async (tx) => {
        for (const { f, lignes } of plan) {
          await ecrireVerrouillee(tx.imageAsset, f.slug, "image", {
            where: { id: f.imageId, updatedAt: lignes.image.updatedAt },
            data: donnees(f, "image", lignes.image),
          });
          if (Object.keys(f.avant.traduction).length > 0) {
            await ecrireVerrouillee(tx.imageAssetTranslation, f.slug, "traduction", {
              where: { id: f.traductionId, updatedAt: lignes.traduction.updatedAt },
              data: donnees(f, "traduction", lignes.traduction),
            });
          }
          const relues = await lireLignes(tx, f.slug);
          if (!relues || !TABLES.every((t) => porte(relues[t], f.avant[t]))) {
            throw new Error(`écart restant après retour arrière : ${f.slug}`);
          }
        }
      },
      { timeout: 120000, maxWait: 30000 },
    );
    bilan.retablies = plan.length;
  } catch (err) {
    journal.error(`  ✗ transaction annulée, rien n'est écrit : ${err.message}`);
    bilan.erreurs++;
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

// ─── Licence d'une fiche ─────────────────────────────────────────────────────
//
// Champ `licence` d'une entrée de `fiches.json` (à côté de `module`), écrit tel quel dans les
// colonnes de texte `licenseType` et `licenseUrl` : aucune migration. Absent : CC BY 4.0, sauf
// un logo (module « logo »), réservé avec usage de presse et de citation autorisé, ou une photo du
// fondateur (slug à son nom), réservée sans autorisation. Une valeur inconnue, ou une autre licence pour eux, est
// refusée. Le site lit les mêmes valeurs dans `src/server/image-bank/droits-reserves.ts`. Mode d'emploi : docs/image-bank/LICENCES.md.
// Garde : `tests/unit/seo/seed-images-licence.spec.ts`.
const LICENCES = {
  "cc-by-4.0": "https://creativecommons.org/licenses/by/4.0/",
  "all-rights-reserved": null,
  "all-rights-reserved-press": null,
  // Origine non prouvée : ni licence, ni titulaire, ni « © » annoncés (seul le crédit).
  "no-license-announced": null,
};

/**
 * Seule licence permise pour une photo du fondateur ou un logo : le site l'affiche ainsi quoi que dise
 * la base. `null` : la licence de la fiche est libre de choix.
 */
function toujoursReservee(entree) {
  // Même liste que `src/content/galerie/photos-fondateur.ts` (test croisé), sans pouvoir la lire :
  // ce script est copié seul dans le conteneur.
  if (/(^|-)williams-jullin(-|$)/.test(entree.slug)) {
    return { objet: "une photo du fondateur", licence: "all-rights-reserved" };
  }
  return entree.module === "logo"
    ? { objet: "un logo", licence: "all-rights-reserved-press" }
    : null;
}

/** Défaut du champ `licence`, ou `null` s'il est correct. */
function defautDeLicence(entree) {
  const { licence } = entree;
  if (licence === undefined) return null;
  if (typeof licence !== "string" || !Object.hasOwn(LICENCES, licence)) {
    return `« licence » inconnue : ${JSON.stringify(licence)} (${Object.keys(LICENCES).join(" | ")})`;
  }
  const regle = toujoursReservee(entree);
  if (regle && licence !== regle.licence) {
    return `${regle.objet} : licence « ${regle.licence} » obligatoire, jamais « ${licence} »`;
  }
  return null;
}

/** Colonnes de licence d'une fiche. Lève si le champ est faux : jamais de licence devinée. */
function licenceDe(entree) {
  const defaut = defautDeLicence(entree);
  if (defaut) throw new Error(defaut);
  const licenseType = entree.licence ?? toujoursReservee(entree)?.licence ?? "cc-by-4.0";
  return { licenseType, licenseUrl: LICENCES[licenseType] };
}

/** Ligne d'image et traduction FR d'une fiche des lots (textes de `fiches.json`). */
function depuisFiche(entree) {
  const f = entree.fiche;
  return {
    image: {
      keywordsPrimary: f.keywordsPrimary || null,
      keywordsSecondary: f.keywordsSecondary || null,
      copyrightHolder: entree.copyright,
      ...licenceDe(entree),
      // Image générée : pas de photographe. Le crédit passe par copyrightHolder.
      photographerName: null,
      sourceType: "imported",
      isAiGenerated: true,
      targetCity: entree.villeSlug || null,
    },
    traduction: {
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
    },
  };
}

/** Idem pour une des 133 anciennes images : textes provisoires tirés du slug. */
function depuisAncienne(entree) {
  const titre = `Axion-IA — ${slugToTitle(entree.slug)}`;
  return {
    image: {
      keywordsPrimary: entree.keywordsPrimary || null,
      copyrightHolder: "Axion-IA",
      ...licenceDe(entree),
      sourceType: entree.sourceType || (entree.module === "logo" ? "original" : "imported"),
      isAiGenerated: entree.isAiGenerated === true, // images importées par Will, pas générées
      targetCity: entree.targetCity || null,
      geoPosition: entree.geoPosition || null,
      geoPlacename: entree.geoPlacename || null,
      targetFormat: entree.targetFormat || null,
    },
    traduction: {
      title: titre,
      alt: titre,
      caption: `${MODULE_LABELS[entree.module] || "Axion-IA"} — ${slugToTitle(entree.slug)}`,
    },
  };
}

/**
 * Crée (jamais ne modifie) les entrées. Un slug déjà présent est ignoré.
 *
 * 🔴 GEO-089 — ce script ne doit JAMAIS réécrire une ligne existante ici. Un `upsert`
 * écrasait à chaque passage les textes enrichis (`title`, `alt`, `caption`) par une
 * dérivation du slug, remettait `isPublished` à vrai et faisait bouger `publishedAt` et
 * `updatedAt`, donc les `lastmod` : un signal de fraîcheur mensonger. Le semis garantit
 * qu'une image EXISTE ; il n'est pas propriétaire de son contenu.
 * Garde : `tests/unit/seo/seed-images-nepas-ecraser.spec.ts`.
 *
 * `db` = client Prisma. `aBlanc` : tout est lu, rien n'est écrit, et `crees` compte ce qui
 * serait créé. Rend { crees, ignores, erreurs, attente }.
 */
async function semer(db, entrees, enLigne, { journal = console, aBlanc = false } = {}) {
  const bilan = { crees: 0, ignores: 0, erreurs: 0, attente: 0 };
  const verbe = aBlanc ? "à créer" : "créée";
  for (const entree of entrees) {
    const nom = `[${entree.module}] ${entree.slug}`;
    try {
      const { image, traduction: textes } = enLigne(entree);
      const existant = await db.imageAsset.findUnique({
        where: { slug: entree.slug },
        select: { id: true, isActive: true, deletedAt: true },
      });
      const traduction = {
        languageCode: "fr",
        slug: entree.slug,
        ...textes,
        isPublished: true,
        publishedAt: new Date(),
      };
      if (existant) {
        // Image connue : on ne republie rien. Seul cas comblé : traduction FR
        // totalement absente (création interrompue) — jamais une ligne existante,
        // jamais une image désactivée ou supprimée.
        const cachee = existant.isActive === false || Boolean(existant.deletedAt);
        const fr = cachee
          ? null
          : await db.imageAssetTranslation.findUnique({
              where: { imageId_languageCode: { imageId: existant.id, languageCode: "fr" } },
              select: { id: true },
            });
        if (cachee || fr) {
          bilan.ignores++;
          continue;
        }
        if (!aBlanc) {
          await db.imageAssetTranslation.create({ data: { imageId: existant.id, ...traduction } });
        }
        bilan.crees++;
        journal.log(`  ✓ ${nom} (traduction FR ${verbe})`);
        continue;
      }
      // Conteneur sans les 3 fichiers (semis lancé avant leur mise en ligne) : ne rien
      // créer. Une fiche publiée sans fichier serait en 404, et ses dimensions seraient
      // inventées. Elle passera au semis suivant.
      const manquants = fichiersDe(entree.slug).filter(
        (f) => !fs.existsSync(path.join(RACINE_PUBLIC, f)),
      );
      if (manquants.length > 0) {
        bilan.attente++;
        journal.log(`  … ${nom} (en attente : ${manquants.join(", ")} absent)`);
        continue;
      }
      const donnees = {
        slug: entree.slug,
        filePath: `images/${entree.slug}.webp`,
        thumbnailPath: cheminSiPresent(`images/${entree.slug}-thumb.webp`),
        avifPath: `images/${entree.slug}.avif`,
        fileFormat: "webp",
        // Dimensions, orientation, ratio, taille et empreinte : lus dans le fichier.
        ...faitsDuFichier(`images/${entree.slug}.webp`),
        aiModel: null,
        isActive: true,
        publishedAt: new Date(),
        isFeatured: false,
        module: entree.module,
        subModule: entree.subModule || null,
        requiresHumanReview: false,
        watermarkEnabled: false,
        seoScore: 0,
        targetCountries: ["FR", "BE", "CH", "LU"],
        targetLanguages: ["fr"],
        ...image,
        // Image et fiche dans UNE transaction : jamais d'image sans sa fiche.
        translations: { create: traduction },
      };
      if (!aBlanc) await db.imageAsset.create({ data: donnees });
      bilan.crees++;
      journal.log(`  ✓ ${nom} (${verbe}, ${donnees.width} × ${donnees.height})`);
    } catch (err) {
      journal.error(`  ✗ ${nom}: ${err.message}`);
      bilan.erreurs++;
    }
  }
  return bilan;
}

/** Fiches des lots, en création seule. */
async function semerFiches(db, fiches, journal = console, aBlanc = false) {
  return semer(db, fiches, depuisFiche, { journal, aBlanc });
}

/**
 * Plan de l'import automatique : LECTURE SEULE. Ne retient que les slugs totalement absents
 * de la base, absents de `images-masquees.ts`, et dont les 3 fichiers sont servis et lisibles.
 */
async function planifierCreations(db, fiches, masquees, journal = console) {
  const plan = { aCreer: [], presentes: 0, cachees: 0, attente: 0, erreurs: 0 };
  for (const entree of fiches) {
    try {
      const existant = await db.imageAsset.findUnique({
        where: { slug: entree.slug },
        select: { id: true },
      });
      if (existant) {
        plan.presentes++;
        continue;
      }
      if (masquees.has(entree.slug)) {
        plan.cachees++;
        continue;
      }
      const manquants = fichiersDe(entree.slug).filter(
        (f) => !fs.existsSync(path.join(RACINE_PUBLIC, f)),
      );
      if (manquants.length > 0) {
        plan.attente++;
        journal.log(`  … ${entree.slug} (en attente : ${manquants.join(", ")} absent)`);
        continue;
      }
      faitsDuFichier(`images/${entree.slug}.webp`); // lève si le fichier est illisible
      plan.aCreer.push(entree);
      journal.log(`  + ${entree.slug} (à créer)`);
    } catch (err) {
      plan.erreurs++;
      journal.error(`  ✗ ${entree.slug}: ${err.message}`);
    }
  }
  return plan;
}

/** Champs courts d'une fiche hors textes → longueur de la colonne. `copyright` et `module` sont exigés. */
const COLONNES_FICHE = { slug: 255, module: 20, copyright: 255, subModule: 60, villeSlug: 80 };

/**
 * Champs que la base refuserait à la création et que `defautsDesLots` (textes seuls) ne
 * regarde pas : l'essai à blanc les annonce, au lieu d'une création partielle.
 */
function defautsDesChampsCourts(fiches) {
  const defauts = [];
  for (const e of fiches) {
    const licence = defautDeLicence(e);
    if (licence) defauts.push(`${e.slug} : ${licence}`);
    for (const [champ, max] of Object.entries(COLONNES_FICHE)) {
      const v = e[champ];
      // Même règle que `semer` et `depuisFiche` : vide = `null` en base.
      if (!v && (champ === "subModule" || champ === "villeSlug")) continue;
      if (!estTexteNonVide(v))
        defauts.push(`${e.slug} : « ${champ} » vide, absent ou pas un texte`);
      else if ([...v].length > max) {
        defauts.push(`${e.slug} : « ${champ} » trop long (${[...v].length} > ${max})`);
      }
    }
  }
  return defauts;
}

/**
 * Import automatique (« nouvelles-seulement » avec `--plafond`) : plan, refus éventuel, puis
 * création des seuls slugs du plan. Plus strict que `semer` : une image connue n'est JAMAIS
 * touchée, même sans traduction FR. Refuse tout, sans rien écrire, si une fiche est mal
 * formée, si une lecture échoue, si la base ne connaît aucune fiche ou si le plafond est
 * dépassé. Les lignes « PLAN » et « IMPORT » sont lues par image-bank-import-auto.yml.
 * Garde : `tests/unit/ci/import-images-automatique.spec.ts`.
 */
async function semerNouvellesControle(db, fiches, options) {
  const { plafond, aBlanc = false, masquees = lireSlugsMasques(), journal = console } = options;
  const plan = await planifierCreations(db, fiches, masquees, journal);
  const n = plan.aCreer.length;
  journal.log(
    `PLAN creations=${n} presentes=${plan.presentes} cachees=${plan.cachees} attente=${plan.attente} erreurs=${plan.erreurs}`,
  );
  const defauts =
    n > 0 ? [...defautsDesLots(plan.aCreer), ...defautsDesChampsCourts(plan.aCreer)] : [];
  if (plan.erreurs > 0) defauts.push(`${plan.erreurs} fiche(s) en erreur`);
  if (plan.presentes === 0) {
    defauts.push("aucune fiche connue en base : base vide ou mauvaise base");
  }
  if (n > plafond) defauts.push(`${n} créations, plafond ${plafond}`);
  if (defauts.length > 0) throw new RefusLots(defauts);
  if (aBlanc || n === 0) return { ...plan, crees: 0 };
  const bilan = await semerFiches(db, plan.aCreer, journal);
  if (bilan.erreurs > 0 || bilan.crees !== n) {
    throw new Error(
      `import incomplet : ${bilan.crees} créée(s) sur ${n}, ${bilan.erreurs} erreur(s)`,
    );
  }
  journal.log(`IMPORT creations=${bilan.crees}`);
  return { ...plan, crees: bilan.crees };
}

/** Les 133 anciennes images, en création seule. */
async function semerAnciennes(db, journal = console, aBlanc = false) {
  return semer(db, IMAGE_ENTRIES, depuisAncienne, { journal, aBlanc });
}

async function main() {
  verifierArguments();
  const { Prisma, PrismaClient } = require("/app/prisma/generated/client");
  const prisma = new PrismaClient();
  try {
    await seed(prisma, lirePortee(), {
      aBlanc: lireABlanc(),
      plafond: lirePlafond(),
      sauvegardeSeule: lireSauvegardeSeule(),
      retablir: lireRetablir(),
      nullJson: Prisma.DbNull,
    });
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * Portée du semis :
 *  - « nouvelles-seulement » (DÉFAUT, la plus sûre) : fiches des lots absentes de la base,
 *    en création seule (Williams et les lots supplémentaires) ; les anciennes images ne
 *    sont même pas lues ;
 *  - « toutes » : en plus, les 133 anciennes images absentes, elles aussi en création seule ;
 *  - « maj-textes-lots » : textes seuls des fiches des lots déjà en base (voir plus haut).
 * Toute autre valeur est refusée.
 */
const PORTEE_DEFAUT = "nouvelles-seulement";
const PORTEES = ["toutes", "nouvelles-seulement", "maj-textes-lots"];

function lirePortee(env = process.env, argv = process.argv) {
  const arg = argv.find((a) => a.startsWith("--portee="));
  const valeur = (arg ? arg.slice("--portee=".length) : env.SEED_PORTEE) || PORTEE_DEFAUT;
  if (!PORTEES.includes(valeur)) {
    throw new Error(`portée inconnue : « ${valeur} » (${PORTEES.join(" | ")})`);
  }
  return valeur;
}

/** Chemin du fichier des valeurs d'avant : `--sauvegarde=` ou SEED_SAUVEGARDE. */
function lireSauvegarde(env = process.env, argv = process.argv) {
  const arg = argv.find((a) => a.startsWith("--sauvegarde="));
  return (arg ? arg.slice("--sauvegarde=".length) : env.SEED_SAUVEGARDE) || SAUVEGARDE_DEFAUT;
}

/** `--sauvegarde-seule` : écrit les valeurs d'avant, aucune écriture en base. */
function lireSauvegardeSeule(argv = process.argv) {
  return argv.includes("--sauvegarde-seule");
}

/** `--retablir=<sauvegarde.json>` : retour arrière de « maj-textes-lots » ; `null` si absent. */
function lireRetablir(argv = process.argv) {
  const arg = argv.find((a) => a.startsWith("--retablir="));
  if (!arg) return null;
  const fichier = arg.slice("--retablir=".length);
  if (!fichier) throw new Error("--retablir= exige un fichier");
  return fichier;
}

/** `--plafond=N` : nombre maximal de créations ; `null` si absent, refus si illisible. */
function lirePlafond(argv = process.argv) {
  const arg = argv.find((a) => a.startsWith("--plafond="));
  if (!arg) return null;
  const valeur = arg.slice("--plafond=".length);
  if (!/^[1-9][0-9]{0,3}$/.test(valeur)) throw new Error(`plafond illisible : « ${valeur} »`);
  return Number(valeur);
}

/** Refuse un argument inconnu : un `--a-blanc` mal écrit lancerait sinon une vraie écriture. */
function verifierArguments(argv = process.argv.slice(2)) {
  const inconnus = argv.filter(
    (a) =>
      !/^--(portee|sauvegarde|retablir|plafond)=/.test(a) &&
      a !== "--a-blanc" &&
      a !== "--sauvegarde-seule",
  );
  if (inconnus.length > 0) throw new Error(`argument inconnu : ${inconnus.join(", ")}`);
}

/** Mode à blanc, pour toutes les portées : `--a-blanc` ou SEED_A_BLANC=true. */
function lireABlanc(env = process.env, argv = process.argv) {
  return argv.includes("--a-blanc") || env.SEED_A_BLANC === "true";
}

async function seed(
  prisma,
  portee = PORTEE_DEFAUT,
  {
    aBlanc = false,
    sauvegardeSeule = false,
    retablir = null,
    nullJson = null,
    plafond = null,
  } = {},
) {
  if (plafond !== null) {
    if (portee !== "nouvelles-seulement" || sauvegardeSeule || retablir) {
      throw new Error("--plafond ne vaut que pour la portée « nouvelles-seulement »");
    }
    return semerNouvellesControle(prisma, lireToutesLesFiches(), { aBlanc, plafond });
  }
  if (retablir) {
    if (portee !== "maj-textes-lots" || sauvegardeSeule) {
      throw new Error("--retablir ne vaut que seul, avec la portée « maj-textes-lots »");
    }
    return seedRetablirTextes(prisma, retablir, { aBlanc, nullJson });
  }
  if (portee === "maj-textes-lots") return seedMajTextesLots(prisma, aBlanc, sauvegardeSeule);
  if (sauvegardeSeule) {
    throw new Error("--sauvegarde-seule ne vaut que pour la portée « maj-textes-lots »");
  }
  console.log(
    `🌱 Banque d'images — portée « ${portee} », création seule${aBlanc ? " (À BLANC : aucune écriture)" : ""}\n`,
  );
  const bilans = [];
  if (portee === "toutes") {
    bilans.push([
      `${IMAGE_ENTRIES.length} anciennes images`,
      await semerAnciennes(prisma, console, aBlanc),
    ]);
  }
  bilans.push([
    "fiches des lots",
    await semerFiches(prisma, lireToutesLesFiches(), console, aBlanc),
  ]);
  let erreurs = 0;
  for (const [nom, b] of bilans) {
    console.log(
      `── ${nom} : ${b.crees} ${aBlanc ? "à créer (0 écriture)" : "créées"}, ${b.ignores} déjà présentes, ${b.attente} en attente, ${b.erreurs} erreurs ──`,
    );
    erreurs += b.erreurs;
  }
  if (erreurs > 0) process.exit(1);
}

/**
 * `--retablir=` : retour arrière de « maj-textes-lots ». Une fiche sautée est comptée, pas une
 * panne ; sortie 1 sur une erreur, ou si aucune fiche de la sauvegarde n'est en base.
 */
async function seedRetablirTextes(prisma, fichier, options) {
  console.log(
    `🌱 Retour arrière de « maj-textes-lots » depuis ${fichier}${options.aBlanc ? " (À BLANC : aucune écriture)" : ""}`,
  );
  const b = await retablirTextesLots(prisma, fichier, options);
  console.log(
    `── ${b.retablies} fiche(s) rétablie(s) sur ${b.total}${options.aBlanc ? ` (à blanc : ${b.aRetablir} à rétablir, 0 écriture)` : ""}, ${b.dejaRetablies} déjà rétablies, ${b.retouchees} retouchées à la main (sautées), ${b.absentes} absentes en base, ${b.erreurs} erreur(s) ──`,
  );
  if (b.erreurs > 0 || b.absentes === b.total) process.exit(1);
}

/** Portée « maj-textes-lots » : aucune ancienne image, aucune création, textes seuls. */
async function seedMajTextesLots(prisma, aBlanc, sauvegardeSeule = false) {
  console.log(
    `🌱 Axion-IA Image Bank — portée « maj-textes-lots »${aBlanc ? " (À BLANC : aucune écriture)" : ""}${sauvegardeSeule ? " (SAUVEGARDE SEULE : aucune écriture en base)" : ""} : textes seuls des fiches des lots et des anciennes fiches reprises ; tous les autres champs intacts.`,
  );
  let bilan;
  try {
    const lots = lireLotsDesLots();
    const fiches = lots.flatMap((l) => (Array.isArray(l.fiches) ? l.fiches : []));
    console.log(`Avant : ${fiches.length} fiche(s) lues dans le dépôt.`);
    bilan = await majTextesLots(prisma, fiches, {
      aBlanc,
      lots,
      sauvegardeSeule,
      sauvegarde: lireSauvegarde(),
    });
  } catch (err) {
    console.error(`✗ ${err.message}`);
    process.exit(1);
    return;
  }
  console.log(
    `── Avant : ${bilan.aModifier} fiche(s) à mettre à jour sur ${bilan.total} (${bilan.inchangees} déjà à jour, ${bilan.cachees} cachées ignorées, ${bilan.retouchees} retouchées à la main (sautées), ${bilan.absentes} absentes en base) ──`,
  );
  console.log(
    `── Après : ${bilan.modifiees} fiche(s) modifiée(s)${aBlanc ? " (à blanc : 0 écriture)" : ""}, ${bilan.restantes} écart(s) restant(s), ${bilan.erreurs} erreur(s) ──`,
  );
  if (bilan.lues === 0) {
    console.error("✗ Aucune fiche lue en base : le passage ne prouve rien.");
    process.exit(1);
    return;
  }
  if (bilan.erreurs > 0 || bilan.restantes > 0) process.exit(1);
}

module.exports = {
  RACINE_PUBLIC,
  IMAGE_ENTRIES,
  geometrie,
  lireDimensionsWebp,
  faitsDuFichier,
  fichiersDe,
  verifierArguments,
  lirePlafond,
  semerNouvellesControle,
  main,
  majTextesLots,
  retablirTextesLots,
  lireRetablir,
  lireAnciensTextes,
  empreinteTexte,
  CHAMPS_TEXTE: [...CHAMPS_TEXTE_IMAGE, ...CHAMPS_TEXTE_TRADUCTION],
  ecartsDeTextes,
  defautsDesLots,
  lireSlugsMasques,
  lireLotsDesLots,
  lireLotAnciennes,
  lireFichesDesLots,
  lireABlanc,
  lireSauvegarde,
  lireSauvegardeSeule,
  RefusLots,
  PORTEES,
  semerFiches,
  semerAnciennes,
  LICENCES,
  licenceDe,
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
