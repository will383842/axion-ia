// Candidature commerciale : options, zones et libellés, SANS Zod.
//
// Le parcours (`components/forms/commercial-application`) n'a besoin que de ces
// listes. Tant qu'elles vivaient dans `model.ts`, les importer livrait aussi au
// navigateur le schéma et la bibliothèque Zod, qui ne servent qu'au serveur.
// ⛔ Aucun import de `zod` ni de `./model` ici.

/** Clé localStorage de la sauvegarde auto (le candidat peut fermer et revenir). */
export const COMMERCIAL_APPLICATION_STORAGE_KEY = "axionia-candidature-commercial-v1";

// ── Options à choix (chips) ─────────────────────────────────────────────────

export interface ChoiceOption {
  readonly id: string;
  readonly label: string;
}

/**
 * Taille du carnet d'adresses dirigeants.
 *
 * 🔑 C'est la question la PLUS PRÉDICTIVE du recrutement, et elle manquait.
 * Le reste du tunnel mesure l'EXPÉRIENCE (années de B2B, types de clients,
 * parcours détaillé) ; aucun champ ne mesurait le STOCK — combien de dirigeants
 * cette personne peut appeler *demain matin*. Or c'est ce stock qui décide
 * s'il y aura un contact déposé dans les 30 jours, c'est-à-dire la seule
 * métrique qui compte pour ce réseau (cf. `docs/plan-recrutement-apporteurs-daffaires.md` §1).
 *
 * Formulée « demain matin » et non « connaissez-vous des dirigeants » : la
 * seconde invite à compter les rencontres de salon, la première force à penser
 * à ceux qui décrocheraient vraiment.
 */
export const CARNET_DIRIGEANTS_OPTIONS = [
  { id: "0-5", label: "Moins de 5" },
  { id: "5-20", label: "5 à 20" },
  { id: "20-50", label: "20 à 50" },
  { id: "50-150", label: "50 à 150" },
  { id: "150-plus", label: "Plus de 150" },
] as const satisfies readonly ChoiceOption[];

export const B2B_ANNEES_OPTIONS = [
  { id: "moins-1", label: "Moins d'1 an" },
  { id: "1-3", label: "1 à 3 ans" },
  { id: "3-5", label: "3 à 5 ans" },
  { id: "5-10", label: "5 à 10 ans" },
  { id: "plus-10", label: "Plus de 10 ans" },
] as const satisfies readonly ChoiceOption[];

export const TYPES_CLIENTS_OPTIONS = [
  { id: "entreprises", label: "Entreprises" },
  { id: "particuliers", label: "Particuliers" },
  { id: "secteur-public", label: "Secteur public" },
  { id: "mixte", label: "Mixte" },
] as const satisfies readonly ChoiceOption[];

export const IA_OUTILS_OPTIONS = [
  { id: "chatgpt", label: "ChatGPT" },
  { id: "claude", label: "Claude" },
  { id: "gemini", label: "Gemini" },
  { id: "copilot", label: "Copilot" },
  { id: "mistral", label: "Mistral" },
  { id: "perplexity", label: "Perplexity" },
  { id: "autre", label: "Autre" },
] as const satisfies readonly ChoiceOption[];

export const INFORMATIQUE_USAGES_OPTIONS = [
  { id: "crm", label: "CRM" },
  { id: "excel-sheets", label: "Excel / Sheets" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "emailing", label: "Emailing" },
  { id: "visio", label: "Visio" },
  { id: "autre", label: "Autre" },
] as const satisfies readonly ChoiceOption[];

export const DEPLACEMENT_OPTIONS = [
  { id: "oui", label: "Oui" },
  { id: "ponctuellement", label: "Ponctuellement" },
  { id: "non", label: "Non" },
] as const satisfies readonly ChoiceOption[];

export const STATUT_OPTIONS = [
  { id: "independant", label: "Déjà indépendant" },
  { id: "auto-entrepreneur", label: "Auto-entrepreneur" },
  { id: "salarie", label: "Salarié" },
  { id: "en-recherche", label: "En recherche" },
  { id: "creation-statut", label: "Je créerai mon statut" },
] as const satisfies readonly ChoiceOption[];

/**
 * Canaux par lesquels un candidat peut avoir connu l'offre.
 *
 * 🔴 UNE ENTRÉE PAR ANNONCE, sans exception. Sans son id propre, un canal
 * arrive indistinguable de tous les autres : l'écran Ops → Annonces
 * recrutement, qui existe pour dire quelle annonce rapporte, ne peut plus rien
 * dire, et on paie des annonces à l'aveugle.
 *
 * Purement additif : `sourceConnaissance` n'est consommé qu'en affichage
 * (`optionLabel`) — il partait aussi au CRM comme chaîne libre jusqu'au 19/09,
 * date à laquelle le dossier apporteur a cessé d'y partir (B2). Aucun contrat
 * à propager, aucune migration.
 *
 * Cf. `docs/annonce-leboncoin-recrutement.md` et l'entrée mémoire
 * « réseau apporteurs — ajouter un canal d'annonce ».
 */
export const SOURCE_OPTIONS = [
  { id: "memorial-isere", label: "Le Mémorial de l’Isère" },
  /** Annonce nationale Le Bon Coin → landing `/leboncoin`. */
  { id: "leboncoin", label: "Le Bon Coin" },
  /**
   * Annonce Indeed → landing `/indeed`.
   * ⚠️ Indeed ne moissonne pas le `JobPosting` du site : le dépôt y est manuel.
   */
  { id: "indeed", label: "Indeed" },
  /**
   * Annonce jemepropose.com → page SEO
   * `/apporteur-affaires-independant-formation-ia-entreprise`, et non une
   * landing de réception : ce canal a sa page indexable propre, parce que son
   * intitulé vise un cluster de requêtes distinct.
   */
  { id: "jemepropose", label: "jemepropose.com" },
  /**
   * Post ou publicité Facebook / Instagram → landing `/apporteur-affaires` (tunnel
   * 2026-09-03). Posé AUTOMATIQUEMENT par le formulaire court de la landing :
   * le visiteur ne se voit jamais poser la question « comment nous as-tu
   * connus ? » — la page le sait. Le dossier complet, ouvert depuis l'e-mail,
   * arrive pré-rempli avec cette même valeur (brouillon local du wizard).
   */
  { id: "facebook", label: "Facebook / Instagram" },
  { id: "site-web", label: "Site web Axion-IA.com" },
  { id: "qr-code", label: "QR code" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "bouche-a-oreille", label: "Bouche à oreille" },
  { id: "autre", label: "Autre" },
] as const satisfies readonly ChoiceOption[];

/** Retrouve le label lisible d’une option (fallback : l’id brut). */
export function optionLabel(options: readonly ChoiceOption[], id: string | undefined): string {
  if (!id) return "—";
  return options.find((o) => o.id === id)?.label ?? id;
}

// ── Zone de travail : régions + départements (métropole + DROM) ─────────────

/** Les 13 régions métropolitaines — sélectionnables d’un tap. */
export const REGIONS_ZONE = [
  "Auvergne-Rhône-Alpes",
  "Bourgogne-Franche-Comté",
  "Bretagne",
  "Centre-Val de Loire",
  "Corse",
  "Grand Est",
  "Hauts-de-France",
  "Île-de-France",
  "Normandie",
  "Nouvelle-Aquitaine",
  "Occitanie",
  "Pays de la Loire",
  "Provence-Alpes-Côte d’Azur",
] as const;

export interface Departement {
  readonly code: string;
  readonly nom: string;
}

/** 101 départements (96 métropole + 5 DROM) — recherche + sélection fine. */
export const DEPARTEMENTS: readonly Departement[] = [
  { code: "01", nom: "Ain" },
  { code: "02", nom: "Aisne" },
  { code: "03", nom: "Allier" },
  { code: "04", nom: "Alpes-de-Haute-Provence" },
  { code: "05", nom: "Hautes-Alpes" },
  { code: "06", nom: "Alpes-Maritimes" },
  { code: "07", nom: "Ardèche" },
  { code: "08", nom: "Ardennes" },
  { code: "09", nom: "Ariège" },
  { code: "10", nom: "Aube" },
  { code: "11", nom: "Aude" },
  { code: "12", nom: "Aveyron" },
  { code: "13", nom: "Bouches-du-Rhône" },
  { code: "14", nom: "Calvados" },
  { code: "15", nom: "Cantal" },
  { code: "16", nom: "Charente" },
  { code: "17", nom: "Charente-Maritime" },
  { code: "18", nom: "Cher" },
  { code: "19", nom: "Corrèze" },
  { code: "2A", nom: "Corse-du-Sud" },
  { code: "2B", nom: "Haute-Corse" },
  { code: "21", nom: "Côte-d’Or" },
  { code: "22", nom: "Côtes-d’Armor" },
  { code: "23", nom: "Creuse" },
  { code: "24", nom: "Dordogne" },
  { code: "25", nom: "Doubs" },
  { code: "26", nom: "Drôme" },
  { code: "27", nom: "Eure" },
  { code: "28", nom: "Eure-et-Loir" },
  { code: "29", nom: "Finistère" },
  { code: "30", nom: "Gard" },
  { code: "31", nom: "Haute-Garonne" },
  { code: "32", nom: "Gers" },
  { code: "33", nom: "Gironde" },
  { code: "34", nom: "Hérault" },
  { code: "35", nom: "Ille-et-Vilaine" },
  { code: "36", nom: "Indre" },
  { code: "37", nom: "Indre-et-Loire" },
  { code: "38", nom: "Isère" },
  { code: "39", nom: "Jura" },
  { code: "40", nom: "Landes" },
  { code: "41", nom: "Loir-et-Cher" },
  { code: "42", nom: "Loire" },
  { code: "43", nom: "Haute-Loire" },
  { code: "44", nom: "Loire-Atlantique" },
  { code: "45", nom: "Loiret" },
  { code: "46", nom: "Lot" },
  { code: "47", nom: "Lot-et-Garonne" },
  { code: "48", nom: "Lozère" },
  { code: "49", nom: "Maine-et-Loire" },
  { code: "50", nom: "Manche" },
  { code: "51", nom: "Marne" },
  { code: "52", nom: "Haute-Marne" },
  { code: "53", nom: "Mayenne" },
  { code: "54", nom: "Meurthe-et-Moselle" },
  { code: "55", nom: "Meuse" },
  { code: "56", nom: "Morbihan" },
  { code: "57", nom: "Moselle" },
  { code: "58", nom: "Nièvre" },
  { code: "59", nom: "Nord" },
  { code: "60", nom: "Oise" },
  { code: "61", nom: "Orne" },
  { code: "62", nom: "Pas-de-Calais" },
  { code: "63", nom: "Puy-de-Dôme" },
  { code: "64", nom: "Pyrénées-Atlantiques" },
  { code: "65", nom: "Hautes-Pyrénées" },
  { code: "66", nom: "Pyrénées-Orientales" },
  { code: "67", nom: "Bas-Rhin" },
  { code: "68", nom: "Haut-Rhin" },
  { code: "69", nom: "Rhône" },
  { code: "70", nom: "Haute-Saône" },
  { code: "71", nom: "Saône-et-Loire" },
  { code: "72", nom: "Sarthe" },
  { code: "73", nom: "Savoie" },
  { code: "74", nom: "Haute-Savoie" },
  { code: "75", nom: "Paris" },
  { code: "76", nom: "Seine-Maritime" },
  { code: "77", nom: "Seine-et-Marne" },
  { code: "78", nom: "Yvelines" },
  { code: "79", nom: "Deux-Sèvres" },
  { code: "80", nom: "Somme" },
  { code: "81", nom: "Tarn" },
  { code: "82", nom: "Tarn-et-Garonne" },
  { code: "83", nom: "Var" },
  { code: "84", nom: "Vaucluse" },
  { code: "85", nom: "Vendée" },
  { code: "86", nom: "Vienne" },
  { code: "87", nom: "Haute-Vienne" },
  { code: "88", nom: "Vosges" },
  { code: "89", nom: "Yonne" },
  { code: "90", nom: "Territoire de Belfort" },
  { code: "91", nom: "Essonne" },
  { code: "92", nom: "Hauts-de-Seine" },
  { code: "93", nom: "Seine-Saint-Denis" },
  { code: "94", nom: "Val-de-Marne" },
  { code: "95", nom: "Val-d’Oise" },
  { code: "971", nom: "Guadeloupe" },
  { code: "972", nom: "Martinique" },
  { code: "973", nom: "Guyane" },
  { code: "974", nom: "La Réunion" },
  { code: "976", nom: "Mayotte" },
];

// ── Mois (libellés FR) ──────────────────────────────────────────────────────

export const MOIS_FR = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

/** `"2026-09"` → `"septembre 2026"` (fallback : la valeur brute). */
export function formatMoisAnnee(value: string | undefined): string {
  if (!value) return "—";
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return value;
  const mois = MOIS_FR[Number(m[2]) - 1];
  return mois ? `${mois} ${m[1]}` : value;
}
