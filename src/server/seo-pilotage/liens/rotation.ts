/**
 * Fiche R9 · Maillage par lots tournants : 300 pages par passage, curseur persistant, pour couvrir
 * tout le plan sans trou ni doublon dans un cycle.
 *
 * Reste sous `LIENS_PILOTAGE_ENABLED` (éteint par défaut) : éteint, le passage saute AVANT toute
 * lecture. Aucune migration : l'état est confié à un stockage INJECTÉ (le worker le branchera, par
 * exemple sur `ContentGenConfig`). Jamais d'URL dans le résultat : des nombres seulement.
 *
 * Ordre du plan : chemins uniques, triés. Le curseur est le DERNIER chemin traité (pas un indice) :
 * si le plan change entre deux passages, la rotation reprend au bon endroit au lieu de dériver.
 * Fin de cycle : le dernier lot est plus court, puis le curseur revient au début (pas de doublon
 * dans un cycle).
 */
import { liensActif } from "./tache";

export const TAILLE_LOT = 300;
/** Profondeur au-delà de laquelle une page est signalée. */
export const PROFONDEUR_MAX = 3;

export interface PageVue {
  /** Instant (ms) de la dernière lecture réussie. */
  readonly vu: number;
  /** Statut HTTP de la page elle-même. */
  readonly statut: number;
  /** Chemins internes cités par la page. */
  readonly cibles: readonly string[];
}

export interface EtatLiens {
  /** Dernier chemin traité ; `null` = début de cycle. */
  readonly curseur: string | null;
  readonly pages: Readonly<Record<string, PageVue>>;
}

export const ETAT_VIDE: EtatLiens = { curseur: null, pages: {} };

export interface StockageEtatLiens {
  readonly lire: () => Promise<EtatLiens | null>;
  readonly ecrire: (etat: EtatLiens) => Promise<void>;
}

export interface LecturePage {
  readonly statut: number;
  readonly liens: readonly string[];
}

export function ordonnerPlan(plan: ReadonlyArray<string>): string[] {
  return [...new Set(plan)].sort();
}

/** Lot suivant du plan, strictement après le curseur ; `curseurSuivant` = `null` en fin de cycle. */
export function lotSuivant(
  plan: ReadonlyArray<string>,
  curseur: string | null,
  taille: number = TAILLE_LOT,
): { readonly lot: string[]; readonly curseurSuivant: string | null } {
  const ordre = ordonnerPlan(plan);
  const restant = curseur === null ? ordre : ordre.filter((c) => c > curseur);
  // Curseur au-delà de la fin (plan réduit) : nouveau cycle.
  const source = restant.length > 0 ? restant : ordre;
  const lot = source.slice(0, taille);
  const finDeCycle = lot.length === source.length;
  return { lot, curseurSuivant: finDeCycle ? null : (lot[lot.length - 1] ?? null) };
}

export interface ResumeMaillage {
  /** Pages du plan déjà lues au moins une fois. */
  readonly lues: number;
  readonly orphelines: number;
  readonly profondeurSup3: number;
  readonly versRedirection: number;
  readonly versErreur: number;
}

/** Analyse du graphe ACCUMULÉ sur les pages du plan déjà lues. Racines : « /fr » puis « / ». */
export function analyserMaillage(
  plan: ReadonlyArray<string>,
  pages: Readonly<Record<string, PageVue>>,
): ResumeMaillage {
  const dansPlan = new Set(plan);
  const lues = [...dansPlan].filter((c) => pages[c] !== undefined);
  const entrants = new Set<string>();
  for (const c of lues) {
    for (const t of pages[c]?.cibles ?? []) if (t !== c) entrants.add(t);
  }
  const racine = ["/fr", "/"].find((r) => pages[r] !== undefined) ?? null;
  const orphelines = lues.filter((c) => c !== racine && !entrants.has(c)).length;

  let profondeurSup3 = 0;
  if (racine !== null) {
    const prof = new Map<string, number>([[racine, 0]]);
    let file = [racine];
    while (file.length > 0) {
      const suite: string[] = [];
      for (const c of file) {
        for (const t of pages[c]?.cibles ?? []) {
          if (pages[t] === undefined || prof.has(t)) continue;
          prof.set(t, (prof.get(c) ?? 0) + 1);
          suite.push(t);
        }
      }
      file = suite;
    }
    for (const [c, p] of prof) if (dansPlan.has(c) && p > PROFONDEUR_MAX) profondeurSup3++;
  }

  let versRedirection = 0;
  let versErreur = 0;
  for (const c of lues) {
    for (const t of new Set(pages[c]?.cibles ?? [])) {
      const s = pages[t]?.statut;
      if (s === undefined) continue;
      if (s >= 300 && s < 400) versRedirection++;
      else if (s >= 400 && s < 500) versErreur++;
    }
  }
  return { lues: lues.length, orphelines, profondeurSup3, versRedirection, versErreur };
}

export type IssuePassageLiens =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly traitees: number;
      readonly illisibles: number;
      readonly cycleBoucle: boolean;
      readonly resume: ResumeMaillage;
    };

export async function passageLiens(deps: {
  readonly lirePlan: () => Promise<ReadonlyArray<string> | null>;
  readonly lirePage: (chemin: string) => Promise<LecturePage | null>;
  readonly stockage: StockageEtatLiens;
  readonly maintenant?: () => number;
  readonly taille?: number;
  readonly env?: Readonly<Record<string, string | undefined>>;
}): Promise<IssuePassageLiens> {
  if (!liensActif(deps.env ?? process.env)) return { issue: "saute", motif: "liens_eteint" };
  const maintenant = deps.maintenant ?? Date.now;

  let plan: ReadonlyArray<string> | null = null;
  try {
    plan = await deps.lirePlan();
  } catch {
    plan = null; // un message d'erreur réseau peut porter une URL : jamais relayé
  }
  if (!plan || plan.length === 0) return { issue: "saute", motif: "plan_indisponible" };

  let etat: EtatLiens = ETAT_VIDE;
  try {
    etat = (await deps.stockage.lire()) ?? ETAT_VIDE;
  } catch {
    return { issue: "saute", motif: "etat_illisible" }; // sans curseur, on ne repart pas à zéro à l'aveugle
  }

  const { lot, curseurSuivant } = lotSuivant(plan, etat.curseur, deps.taille);
  const pages: Record<string, PageVue> = { ...etat.pages };
  let illisibles = 0;
  for (const chemin of lot) {
    let lecture: LecturePage | null = null;
    try {
      lecture = await deps.lirePage(chemin);
    } catch {
      lecture = null;
    }
    if (!lecture) {
      illisibles++; // non lue : ni « vue », ni comptée dans la couverture
      continue;
    }
    pages[chemin] = { vu: maintenant(), statut: lecture.statut, cibles: [...lecture.liens] };
  }
  // Pages sorties du plan : retirées, l'état ne grossit pas sans fin.
  const dansPlan = new Set(plan);
  for (const c of Object.keys(pages)) if (!dansPlan.has(c)) delete pages[c];

  try {
    await deps.stockage.ecrire({ curseur: curseurSuivant, pages });
  } catch {
    return { issue: "saute", motif: "etat_non_ecrit" };
  }
  return {
    issue: "fait",
    traitees: lot.length - illisibles,
    illisibles,
    cycleBoucle: curseurSuivant === null,
    resume: analyserMaillage(plan, pages),
  };
}
