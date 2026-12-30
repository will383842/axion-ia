/**
 * Porte qualité : PLAFOND DE SÉCURITÉ du jour (Q11, conception § 10.1, § 10.5).
 *
 * Une LIMITE HAUTE, jamais un objectif : aucun quota, aucun minimum à publier. Le plafond
 * du jour est le MINIMUM de toutes les limites connues : plafond de la porte (bas par
 * défaut), plafonds existants (`MAX_PUBLISH_PER_DAY`, `daily_generation_cap`…), capacité de
 * relecture humaine et capacité de coût (budget du jour / coût par contenu). La rampe
 * 150/300/1 000 est donc neutralisée tant que Will n'a pas relevé le plafond de la porte.
 * Module pur. Une valeur illisible ne relève jamais le plafond : elle est ignorée, et
 * pour le plafond de la porte lui-même elle ramène au défaut bas.
 */

/** Clé `ContentGenConfig`. */
export const CLE_PLAFOND_SECURITE = "porte_plafond_securite";
/** Plafond de départ (phase d'observation puis démarrage prudent) : une limite, pas une cible. */
export const PLAFOND_SECURITE_PAR_DEFAUT = 3;

/** Bornes du plafond de départ que le propriétaire choisit dans la console. */
export const BORNES_PLAFOND_DEPART = { min: 1, max: 20 } as const;

export function plafondDepartValide(v: unknown): v is number {
  const { min, max } = BORNES_PLAFOND_DEPART;
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

/**
 * Configuration avec le plafond de départ choisi. Les autres réglages de la clé sont gardés. Le retour
 * arrière du coupe-circuit (`plafondPrecedent`) ne remonte jamais au-dessus du nouveau choix.
 */
export function configPlafondDepart(
  brut: unknown,
  plafondActuel: number,
  choisi: number,
): Record<string, unknown> {
  const base =
    typeof brut === "object" && brut !== null && !Array.isArray(brut)
      ? (brut as Record<string, unknown>)
      : {};
  return { ...base, plafondJour: choisi, plafondPrecedent: Math.min(plafondActuel, choisi) };
}

export interface ReglagePlafond {
  readonly plafondJour: number;
  readonly capaciteRelectureJour: number | null;
  readonly budgetJourUsd: number | null;
  readonly coutParContenuUsd: number | null;
}

/**
 * Un nombre stocké en texte (`"100"`) se lit comme un nombre : la console et les variables
 * d'environnement écrivent souvent des chaînes. Seul un décimal simple est accepté ; tout autre
 * texte (`"cent"`, `"1e3"`, `"-5"`, `""`) reste illisible.
 */
const nombreLu = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && /^\s*\d+(\.\d+)?\s*$/.test(v)) return Number(v.trim());
  return null;
};
const entierPositifOuNul = (v: unknown): number | null => {
  const n = nombreLu(v);
  return n !== null && n >= 0 ? Math.floor(n) : null;
};
const positif = (v: unknown): number | null => {
  const n = nombreLu(v);
  return n !== null && n > 0 ? n : null;
};

/** Pas de relèvement par défaut : +1 par relèvement validé par Will. */
export const PAS_RELEVEMENT_PAR_DEFAUT = 1;
/** Borne haute du pas : un relèvement reste un geste prudent, jamais un saut illimité. */
export const PAS_RELEVEMENT_MAX = 100;

/**
 * Pas de relèvement réglable (`pasRelevement` dans la même clé). Absent ou illisible = 1.
 * Le relèvement reste soumis à TOUS les indicateurs : le pas ne change que la hauteur de la marche.
 */
export function pasRelevementDepuisConfig(brut: unknown): number {
  const o =
    typeof brut === "object" && brut !== null && !Array.isArray(brut)
      ? (brut as Record<string, unknown>)
      : {};
  const n = nombreLu(o.pasRelevement);
  if (n === null || n < 1) return PAS_RELEVEMENT_PAR_DEFAUT;
  return Math.min(Math.floor(n), PAS_RELEVEMENT_MAX);
}

export function reglagePlafondDepuisConfig(brut: unknown): ReglagePlafond {
  const o =
    typeof brut === "object" && brut !== null && !Array.isArray(brut)
      ? (brut as Record<string, unknown>)
      : {};
  return {
    // Absent = défaut bas. Présent mais illisible = 0 (pause) : échec fermé, jamais un relèvement.
    plafondJour:
      o.plafondJour === undefined || o.plafondJour === null
        ? PLAFOND_SECURITE_PAR_DEFAUT
        : (entierPositifOuNul(o.plafondJour) ?? 0),
    capaciteRelectureJour: entierPositifOuNul(o.capaciteRelectureJour),
    budgetJourUsd: positif(o.budgetJourUsd),
    coutParContenuUsd: positif(o.coutParContenuUsd),
  };
}

export interface DetailPlafond {
  readonly plafond: number;
  /** Quelle limite est la plus basse (pour l'écran et le journal). */
  readonly limitant: "porte" | "relecture" | "cout" | "existant";
}

/**
 * `plafondsExistants` : limites déjà en vigueur ailleurs (`null` ou ≤ 0 = pas de limite
 * lisible, ignorée : un plafond existant à 0 de config signifie « non réglé »).
 */
export function calculerPlafondSecurite(
  reglage: ReglagePlafond,
  plafondsExistants: ReadonlyArray<number | null | undefined>,
): DetailPlafond {
  let meilleur: DetailPlafond = { plafond: reglage.plafondJour, limitant: "porte" };
  const essayer = (valeur: number | null, limitant: DetailPlafond["limitant"]) => {
    if (valeur !== null && valeur < meilleur.plafond) meilleur = { plafond: valeur, limitant };
  };
  essayer(reglage.capaciteRelectureJour, "relecture");
  if (reglage.budgetJourUsd !== null && reglage.coutParContenuUsd !== null) {
    essayer(Math.floor(reglage.budgetJourUsd / reglage.coutParContenuUsd), "cout");
  }
  for (const p of plafondsExistants) {
    if (typeof p === "number" && Number.isFinite(p) && p > 0) essayer(Math.floor(p), "existant");
  }
  return meilleur;
}

/** `daily_generation_cap` est `{ maxPerDay: N }` (anti-burst) ; un nombre nu est aussi accepté. Sinon : ignoré. */
export function plafondDepuisCapGeneration(brut: unknown): number | null {
  const v =
    typeof brut === "object" && brut !== null ? (brut as { maxPerDay?: unknown }).maxPerDay : brut;
  const n = nombreLu(v);
  return n !== null && n > 0 ? Math.floor(n) : null;
}
