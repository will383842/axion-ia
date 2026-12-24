/**
 * Lecture mensuelle dans le navigateur (lot 20) : logique PURE de la fiche et de son
 * formulaire de dépôt. Aucune écriture, aucun réseau, aucun stockage ici.
 *
 * Règle centrale : une ligne que personne n'a lue n'est JAMAIS « rien à signaler ».
 * Fiche absente, vieille de 35 jours ou plus, datée du futur, ou ligne marquée
 * « non lue » ⇒ « non lu ».
 */

export const CLES_LIGNES = [
  "actions_manuelles",
  "securite",
  "suppressions",
  "videos",
  "exploration",
  "liens_csv",
  "utilisateurs",
  // Lot 29 : lues dans le navigateur faute d'API.
  "bing_ai_performance",
  "bing_site_scan",
  "associations",
  "emails_google",
  // V2-5 : les motifs d'exclusion (export « Pages ») et les trois autres lectures du mois.
  "pages_motifs",
  "signaux_web",
  "https",
  "ameliorations",
  // P-gsc-11 : gestes mensuels sans API, AJOUTÉS EN FIN (une fiche ancienne les lit « non lu »).
  "valider_correction",
  "parametres_exploration",
] as const;

/**
 * Extension équipe 4 (ext. P-gsc-11). Demandées et affichées seulement avec
 * `SEO_FICHE_EQUIPE4_ENABLED="true"` ; éteinte, la fiche est celle d'avant.
 */
export const CLES_LIGNES_EQUIPE4 = [
  "liens_externes",
  "fiche_google_tiers",
  "discover_ia_generative",
  "linkedin_post_inspector",
  "safesearch",
  "recommandations",
  "rapports_enrichis",
  "annotations_sc",
] as const;
export type CleLigne = (typeof CLES_LIGNES)[number] | (typeof CLES_LIGNES_EQUIPE4)[number];

export function clesActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ReadonlyArray<CleLigne> {
  return env["SEO_FICHE_EQUIPE4_ENABLED"] === "true"
    ? [...CLES_LIGNES, ...CLES_LIGNES_EQUIPE4]
    : CLES_LIGNES;
}

export const LIBELLES_LIGNES: Readonly<Record<CleLigne, string>> = {
  actions_manuelles: "Actions manuelles",
  securite: "Sécurité",
  suppressions: "Suppressions",
  videos: "Vidéos",
  exploration: "Statistiques d'exploration",
  liens_csv: "Liens (export CSV)",
  utilisateurs: "Utilisateurs",
  bing_ai_performance: "Bing Webmaster : AI Performance",
  bing_site_scan: "Bing Webmaster : Site Scan (lecture seule)",
  associations: "Associations (Search Console)",
  emails_google: "E-mails de Google (Search Console)",
  pages_motifs: "Pages : aperçu et plus gros motifs d'exclusion (exports déposés)",
  signaux_web: "Signaux Web essentiels (Search Console)",
  https: "HTTPS (Search Console)",
  ameliorations: "Améliorations (données structurées, liens, extraits)",
  valider_correction: "Valider la correction (rapport Pages, Search Console)",
  parametres_exploration: "Paramètres (propriétaires, exploration, hôte)",
  liens_externes: "Liens externes (export « Derniers liens », gardé hors du dépôt public)",
  fiche_google_tiers: "Fiche Google : aucune créée par un tiers (on n'en crée pas)",
  discover_ia_generative: "Discover et IA générative (Search Console)",
  linkedin_post_inspector: "LinkedIn Post Inspector (3 gabarits)",
  safesearch: "SafeSearch",
  recommandations: "Recommandations (Search Console)",
  rapports_enrichis: "Rapports enrichis attendus et présents",
  annotations_sc: "Annotations Search Console (collées à la main)",
};

/**
 * Clé Redis où la fiche déposée est rangée (écrite par le formulaire de dépôt, #2955, qui doit
 * IMPORTER cette constante ; lue par le dossier de l'équipe). Une seule déclaration.
 */
export const CLE_FICHE_MENSUELLE = "seo:lecture-mensuelle:fiche";

export const QUESTIONS_COPILOT = [
  "Quelles pages ont perdu le plus de clics ce mois-ci ?",
  "Quelles pages ont gagné le plus de clics ce mois-ci ?",
  "Quelles requêtes ont une position qui se dégrade ?",
  "Quelles pages sont explorées mais non indexées ?",
  "Quelles pages sont découvertes mais non explorées ?",
  "Y a-t-il des erreurs de serveur dans l'exploration ?",
  "Quelles pages ont des problèmes de données structurées ?",
  "Quelles pages vidéo sont indexées ou exclues, et pourquoi ?",
  "Quelles pages reçoivent le plus de liens externes ?",
  "Quelles pages importantes reçoivent très peu de liens internes ?",
] as const;

/** Une fiche vieille de ce nombre de jours (ou plus) n'est plus une lecture valable. */
export const DELAI_NON_LU_JOURS = 35;

export type StatutLigne = "rien_a_signaler" | "a_signaler" | "non_lue";
export type EtatLecture = "rien_a_signaler" | "alerte" | "non_lu";

export interface LigneFiche {
  readonly statut: StatutLigne;
  readonly note?: string;
}
export interface ReponseCopilot {
  readonly question: string;
  readonly reponse: string;
}
export interface FicheMensuelle {
  /** `YYYY-MM-DD` : jour de la lecture. */
  readonly lueLe: string;
  readonly lignes: Readonly<Record<CleLigne, LigneFiche>>;
  readonly copilot: ReadonlyArray<ReponseCopilot>;
}

export type ResultatDepot =
  | { readonly ok: true; readonly fiche: FicheMensuelle }
  | { readonly ok: false; readonly erreurs: ReadonlyArray<string> };

/** Jour civil à Paris (`AAAA-MM-JJ`) : la date que la personne qui lit a sous les yeux. */
export function jourDeParis(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
}

const MAX_NOTE = 1000;
const RE_DATE = /^\d{4}-\d{2}-\d{2}$/;
const JOUR_MS = 86_400_000;

function jourMs(s: string): number | null {
  if (!RE_DATE.test(s)) return null;
  const ms = Date.parse(`${s}T00:00:00Z`);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10) === s ? ms : null;
}

function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function texte(v: unknown): string | null {
  return typeof v === "string" ? v.trim().slice(0, MAX_NOTE) : null;
}

/**
 * Valide le dépôt du formulaire. Toute lacune est refusée : jamais d'« ok » par omission.
 *
 * `relecture: true` (fiche DÉJÀ stockée, relue par la console et le dossier de l'équipe) : une ligne
 * ABSENTE vaut « non lue » (jamais « rien à signaler »). Une fiche déposée avant l'ajout de lignes
 * (10 lignes au lieu de 14) reste ainsi lisible, et seules les nouvelles lignes sont « non lu ».
 * Le DÉPÔT garde l'exigence de toutes les lignes.
 */
export function validerDepotFiche(
  brut: unknown,
  options: { readonly relecture?: boolean; readonly cles?: ReadonlyArray<CleLigne> } = {},
): ResultatDepot {
  if (!estObjet(brut)) return { ok: false, erreurs: ["La fiche doit être un objet."] };
  const erreurs: string[] = [];

  const lueLe = typeof brut["lueLe"] === "string" ? brut["lueLe"] : "";
  if (jourMs(lueLe) === null) erreurs.push("Date de lecture invalide (AAAA-MM-JJ attendu).");

  const lignesBrutes = estObjet(brut["lignes"]) ? brut["lignes"] : {};
  const lignes = {} as Record<CleLigne, LigneFiche>;
  for (const cle of options.cles ?? clesActives()) {
    const l = lignesBrutes[cle];
    const nom = LIBELLES_LIGNES[cle];
    if (l === undefined && options.relecture === true) {
      lignes[cle] = { statut: "non_lue" };
      continue;
    }
    if (!estObjet(l)) {
      erreurs.push(`Ligne « ${nom} » absente.`);
      continue;
    }
    const statut = l["statut"];
    if (statut !== "rien_a_signaler" && statut !== "a_signaler" && statut !== "non_lue") {
      erreurs.push(`Ligne « ${nom} » : statut inconnu.`);
      continue;
    }
    const note = l["note"] === undefined ? "" : texte(l["note"]);
    if (note === null) {
      erreurs.push(`Ligne « ${nom} » : note illisible.`);
      continue;
    }
    if (statut === "a_signaler" && note === "") {
      erreurs.push(
        `Ligne « ${nom} » : une note est obligatoire quand il y a quelque chose à signaler.`,
      );
      continue;
    }
    lignes[cle] = note === "" ? { statut } : { statut, note };
  }

  const copilotBrut = Array.isArray(brut["copilot"]) ? (brut["copilot"] as unknown[]) : [];
  const copilot: ReponseCopilot[] = [];
  QUESTIONS_COPILOT.forEach((question, i) => {
    const c = copilotBrut[i];
    const reponse = estObjet(c) && c["question"] === question ? texte(c["reponse"]) : null;
    if (reponse === null || reponse === "") {
      erreurs.push(`Question Copilot n° ${i + 1} : réponse absente.`);
    } else {
      copilot.push({ question, reponse });
    }
  });

  if (erreurs.length > 0) return { ok: false, erreurs };
  return { ok: true, fiche: { lueLe, lignes, copilot } };
}

export interface EtatLigne {
  readonly cle: CleLigne;
  readonly libelle: string;
  readonly etat: EtatLecture;
  readonly note: string | null;
}
export interface EtatLectureMensuelle {
  readonly global: EtatLecture;
  readonly lueLe: string | null;
  /** Rappel (P-gsc-11) : date saisie au dernier dépôt, gardée même périmée. */
  readonly dernierPassage: { readonly le: string; readonly ageJours: number } | null;
  /** Vrai = aucune lecture valable : le passage mensuel est à refaire. */
  readonly aRefaire: boolean;
  readonly lignes: ReadonlyArray<EtatLigne>;
}

export function libelleEtat(etat: EtatLecture): string {
  switch (etat) {
    case "alerte":
      return "À signaler";
    case "non_lu":
      return "Non lu";
    case "rien_a_signaler":
      return "Rien à signaler (lu)";
  }
}

/** Âge de la fiche en jours ; `null` si absente, illisible ou datée du futur. */
function ageFiche(fiche: FicheMensuelle | null, aujourdhui: string): number | null {
  if (fiche === null) return null;
  const lue = jourMs(fiche.lueLe);
  const auj = jourMs(aujourdhui);
  if (lue === null || auj === null) return null;
  const age = Math.floor((auj - lue) / JOUR_MS);
  return age >= 0 ? age : null;
}

export function etatLectureMensuelle(
  fiche: FicheMensuelle | null,
  aujourdhui: string,
  cles: ReadonlyArray<CleLigne> = clesActives(),
): EtatLectureMensuelle {
  const age = ageFiche(fiche, aujourdhui);
  const valable = fiche !== null && age !== null && age < DELAI_NON_LU_JOURS;
  const lignes: EtatLigne[] = cles.map((cle) => {
    const libelle = LIBELLES_LIGNES[cle];
    const l = valable ? fiche.lignes[cle] : undefined;
    if (l === undefined || l.statut === "non_lue") {
      return { cle, libelle, etat: "non_lu", note: null };
    }
    if (l.statut === "a_signaler") {
      return { cle, libelle, etat: "alerte", note: l.note ?? null };
    }
    return { cle, libelle, etat: "rien_a_signaler", note: null };
  });
  const global: EtatLecture = lignes.some((l) => l.etat === "alerte")
    ? "alerte"
    : lignes.some((l) => l.etat === "non_lu")
      ? "non_lu"
      : "rien_a_signaler";
  return {
    global,
    lueLe: valable ? fiche.lueLe : null,
    dernierPassage: fiche !== null && age !== null ? { le: fiche.lueLe, ageJours: age } : null,
    aRefaire: !valable,
    lignes,
  };
}
