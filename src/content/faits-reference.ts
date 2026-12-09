// Faits de référence du site, en source unique (plan de corrections du 09/12/2026, fiche corr-sources).
//
// Les pages, les gabarits et les générateurs IMPORTENT ces textes au lieu de les recopier.
// ⚠️ Ce fichier n'importe RIEN de `journee-ia-commun.ts` (sens unique, pas de cycle).
// Aucun chiffre de délai ici : les durées exactes vivent dans les CGV et le devis.

/** Les publics, PME en premier (W 09/12 soir, « Publics »). */
export const PUBLICS_LISTE = [
  "PME",
  "TPE",
  "ETI",
  "grands groupes",
  "administrations et services de l'État",
] as const;

/** Phrase publique des publics (W 09/12 soir, « Publics »). */
export const PUBLICS_SITE_FR =
  "les PME d'abord, et aussi les TPE, les ETI, les grands groupes, les administrations et les services de l'État";

/** Version courte des publics (W 09/12 soir, « Publics »). */
export const PUBLICS_COURT_FR =
  "les entreprises et les organisations, de la PME au grand groupe et aux administrations";

/** Au-delà de l'effectif cible de la Journée IA (W 09/12 soir, « Publics »). */
export const AU_DELA_EFFECTIF_FR = "par site, par service ou par équipe ; au-delà, sur devis";

/** Zone d'intervention (R11, W 09/12). */
export const ZONE_INTERVENTION_FR = "dans vos locaux, partout en France, outre-mer compris";

/** Délai de mise en place : aucun chiffre (W Q8). */
export const DELAI_MISE_EN_PLACE_FR =
  "Des délais rapides : de quelques jours pour un projet simple à plusieurs mois pour une intégration complexe. Délai précisé au devis.";

/** Délai des audits sur mesure et du Coaching IA (R9, W Q8). */
export const DELAI_AU_DEVIS_FR = "délai précisé au devis";

/** Déroulé public de la Journée IA : aucune heure au public (W Q7 bis). */
export const DEROULE_PUBLIC_JOURNEE_IA_FR =
  "Audit le matin : on découvre avec vous ce qui peut vous faire gagner du temps et de la rentabilité. Formation l'après-midi, pour vos équipes.";
