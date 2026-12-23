/**
 * Règles d'argent de la réservation (L6) — module PUR, aucun accès base.
 * Unités : cumuls et montants accordés en DIX-MILLIÈMES de dollar ENTIERS (convention de
 * `lecture-unique/depenses.ts`) ; les dollars ne servent qu'aux entrées/sorties de l'API.
 */
import { MINIMUM_UTILE_USD, plafondsEquipe, type PlafondsEquipe } from "../plafonds";

export const DM = 10_000;
const CENT_DM = 100;
export const enDixMilliemes = (usd: number): number => Math.round(usd * DM);
export const enDollars = (dm: number): number => dm / DM;

export interface Cumuls {
  /** Déjà dépensé (ou réservé) par CE passage. */
  passage: number;
  jour: number;
  semaine: number;
  mois: number;
}

export type CodeRefus =
  | "entree_invalide"
  | "plafonds_absents"
  | "cle_deja_utilisee"
  | "budget_insuffisant"
  | "plafond_passage"
  | "plafond_jour"
  | "plafond_semaine"
  | "plafond_mois";
export type Decision = { accordeUsd: number; accordeDM: number } | { refus: CodeRefus };

const entierPositifOuNul = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

/**
 * Accordé = min(demande, plafond_passage − passage, plafond_jour − jour, plafond_semaine − semaine,
 * plafond_mois − mois), arrondi au CENT INFÉRIEUR ; refus si < minimum utile (6 $). Le refus porte le
 * code du plafond qui limite ; `budget_insuffisant` si c'est la demande elle-même qui est trop petite.
 * Plafonds absents (variable d'environnement manquante) : refus `plafonds_absents` (échec FERMÉ).
 */
export function accorder(
  cumuls: Cumuls,
  demandeUsd: unknown,
  plafonds: PlafondsEquipe | null = plafondsEquipe(),
): Decision {
  if (!plafonds) return { refus: "plafonds_absents" };
  if (
    typeof demandeUsd !== "number" ||
    !Number.isFinite(demandeUsd) ||
    demandeUsd <= 0 ||
    !entierPositifOuNul(cumuls.passage) ||
    !entierPositifOuNul(cumuls.jour) ||
    !entierPositifOuNul(cumuls.semaine) ||
    !entierPositifOuNul(cumuls.mois)
  )
    return { refus: "entree_invalide" };

  const restes: ReadonlyArray<[CodeRefus, number]> = [
    ["plafond_passage", enDixMilliemes(plafonds.passage) - cumuls.passage],
    ["plafond_jour", enDixMilliemes(plafonds.jour) - cumuls.jour],
    ["plafond_semaine", enDixMilliemes(plafonds.semaine) - cumuls.semaine],
    ["plafond_mois", enDixMilliemes(plafonds.mois) - cumuls.mois],
  ];
  let limite: CodeRefus = "budget_insuffisant";
  let plus_petit = enDixMilliemes(demandeUsd);
  // À égalité, la demande l'emporte (le plafond n'est pas la cause) ; entre plafonds, l'ordre ci-dessus.
  for (const [code, reste] of restes) {
    if (reste < plus_petit) {
      plus_petit = reste;
      limite = code;
    }
  }
  const accordeDM = Math.floor(Math.max(0, plus_petit) / CENT_DM) * CENT_DM;
  if (accordeDM < enDixMilliemes(MINIMUM_UTILE_USD)) return { refus: limite };
  return { accordeUsd: enDollars(accordeDM), accordeDM };
}

// ─────────────────────────── Sortie du CLI et coût retenu ───────────────────────────

export interface UsageModele {
  e: number;
  s: number;
  ce: number;
  cl: number;
  usd?: number;
}
export interface SortieCli {
  declare: number | null;
  modeles: Record<string, UsageModele>;
  totaux: { e: number; s: number; ce: number; cl: number };
}

const MAX_MODELES = 10;
const MAX_JETONS = 1e12;
const MAX_JSON_OCTETS = 4096;
const nombreSur = (v: unknown, max = MAX_JETONS): number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : 0;

/** Lit la sortie JSON de `claude -p` : tolérante (jamais d'exception), bornée (10 modèles, 4 Ko). */
export function lireSortieCli(brut: unknown): SortieCli {
  const vide: SortieCli = { declare: null, modeles: {}, totaux: { e: 0, s: 0, ce: 0, cl: 0 } };
  if (typeof brut !== "object" || brut === null || Array.isArray(brut)) return vide;
  const o = brut as Record<string, unknown>;
  const d = o["total_cost_usd"];
  const declare = typeof d === "number" && Number.isFinite(d) && d >= 0 ? d : null;
  const modeles: Record<string, UsageModele> = {};
  const mu = o["modelUsage"];
  if (typeof mu === "object" && mu !== null && !Array.isArray(mu)) {
    for (const [nom, v] of Object.entries(mu as Record<string, unknown>)) {
      if (Object.keys(modeles).length >= MAX_MODELES) break;
      if (typeof v !== "object" || v === null) continue;
      const u = v as Record<string, unknown>;
      const ligne: UsageModele = {
        e: nombreSur(u["inputTokens"]),
        s: nombreSur(u["outputTokens"]),
        ce: nombreSur(u["cacheCreationInputTokens"]),
        cl: nombreSur(u["cacheReadInputTokens"]),
      };
      const usd = u["costUSD"];
      if (typeof usd === "number" && Number.isFinite(usd) && usd >= 0) ligne.usd = usd;
      const cle = nom.slice(0, 80);
      modeles[cle] = ligne;
      if (JSON.stringify(modeles).length > MAX_JSON_OCTETS) {
        delete modeles[cle];
        break;
      }
    }
  }
  const totaux = Object.values(modeles).reduce(
    (t, m) => ({ e: t.e + m.e, s: t.s + m.s, ce: t.ce + m.ce, cl: t.cl + m.cl }),
    { e: 0, s: 0, ce: 0, cl: 0 },
  );
  return { declare, modeles, totaux };
}

export interface Grille {
  connu: (modele: string) => boolean;
  calcul: (modele: string, e: number, s: number, cl: number, ce: number) => number;
}

/**
 * Recalcul jetons × grille. Un seul modèle sans prix connu ⇒ `usd: null` (on ne devine pas) : la
 * grille n'est JAMAIS interrogée pour un modèle hors liste (elle replierait sur Sonnet 4.6).
 */
export function recalculer(
  modeles: Record<string, UsageModele>,
  grille: Grille,
): { usd: number | null; sansPrix: boolean } {
  const noms = Object.keys(modeles);
  if (noms.length === 0) return { usd: null, sansPrix: false };
  if (noms.some((n) => !grille.connu(n))) return { usd: null, sansPrix: true };
  let total = 0;
  for (const n of noms) {
    const m = modeles[n]!;
    total += grille.calcul(n, m.e, m.s, m.cl, m.ce);
  }
  return { usd: total, sansPrix: false };
}

export interface CoutRetenu {
  cout: number;
  depassement: boolean;
  alerte: string | null;
}

const valide = (n: number | null): n is number => n !== null && Number.isFinite(n) && n >= 0;

/**
 * Coût compté = max(déclaré, recalculé). Rien de lisible ⇒ la RÉSERVATION entière (on compte large).
 * Réel > réservé ⇒ `depassement` : la ligne garde le réel, le cumul bloquera les suivantes.
 */
export function coutRetenu(e: {
  declare: number | null;
  recalcule: number | null;
  reserve: number;
  modeleSansPrix?: boolean;
}): CoutRetenu {
  const d = valide(e.declare) ? e.declare : null;
  const r = valide(e.recalcule) ? e.recalcule : null;
  if (d === null && r === null)
    return { cout: e.reserve, depassement: false, alerte: "sortie_illisible" };
  // Déclaré absent : le recalcul seul peut sous-compter (sous-agents hors modelUsage) ⇒ plancher = réservation.
  const cout = d === null ? Math.max(e.reserve, r ?? 0) : Math.max(d, r ?? 0);
  let alerte: string | null = null;
  if (d === null) alerte = "sortie_illisible";
  else if (e.modeleSansPrix) alerte = "modele_sans_prix";
  else if (r !== null && Math.abs(d - r) > 0.05 * Math.max(d, r))
    alerte = "ecart_declare_recalcule";
  return { cout, depassement: cout > e.reserve, alerte };
}
