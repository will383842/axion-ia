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
import { alerteCouverture, FENETRE_COUVERTURE_MS, lireCouverture } from "./couverture";
import type { AlerteCouvertureLiens, Couverture } from "./couverture";
import { liensActif } from "./tache";

export const TAILLE_LOT = 300;
/** Profondeur au-delà de laquelle une page est signalée. */
export const PROFONDEUR_MAX = 3;

export interface PageVue {
  /** Instant (ms) de la dernière lecture réussie. */
  readonly vu: number;
  /** Statut HTTP de la page elle-même. */
  readonly statut: number;
  /** Chemins internes cités par la page (normalisés par la lecture). */
  readonly cibles: readonly string[];
}

/** Cible HORS plan sondée à part : son statut ne sert qu'à compter les liens vers 3xx / 4xx. */
export interface SondeHorsPlan {
  readonly vu: number;
  readonly statut: number;
}

export interface EtatLiens {
  /** Dernier chemin traité ; `null` = début de cycle. */
  readonly curseur: string | null;
  readonly pages: Readonly<Record<string, PageVue>>;
  /** Cibles hors plan déjà sondées (3xx / 4xx gardés à part, jamais mêlés aux pages du plan). */
  readonly hors: Readonly<Record<string, SondeHorsPlan>>;
  /** Pages du plan essayées et restées illisibles (ni vues, ni comptées dans la couverture). */
  readonly illisibles: readonly string[];
  /** Instant (ms) du premier passage ; `null` = jamais passé. */
  readonly debut: number | null;
  /** Cycles complets terminés. */
  readonly cycles: number;
  /** Lots consécutifs retentés faute de lectures suffisantes. */
  readonly lotsEnEchec: number;
}

export const ETAT_VIDE: EtatLiens = {
  curseur: null,
  pages: {},
  hors: {},
  illisibles: [],
  debut: null,
  cycles: 0,
  lotsEnEchec: 0,
};

/**
 * Forme STOCKÉE, compacte : chaque chemin n'est écrit qu'une fois (table `t`), le reste ne parle
 * qu'en identifiants numériques. Instants en minutes.
 */
export interface EtatCompact {
  readonly v: 2;
  readonly c: string | null;
  readonly t: readonly string[];
  /** [id, vu (min), statut, ids des cibles] */
  readonly p: ReadonlyArray<readonly [number, number, number, readonly number[]]>;
  /** [id, vu (min), statut] */
  readonly h: ReadonlyArray<readonly [number, number, number]>;
  readonly i: readonly number[];
  readonly d: number | null;
  readonly n: number;
  readonly e: number;
}

const MIN_MS = 60_000;

export function compacterEtat(etat: EtatLiens): EtatCompact {
  const t: string[] = [];
  const ids = new Map<string, number>();
  const id = (c: string): number => {
    let n = ids.get(c);
    if (n === undefined) {
      n = t.length;
      t.push(c);
      ids.set(c, n);
    }
    return n;
  };
  const p = Object.entries(etat.pages).map(
    ([c, v]) => [id(c), Math.floor(v.vu / MIN_MS), v.statut, v.cibles.map((x) => id(x))] as const,
  );
  const h = Object.entries(etat.hors).map(
    ([c, v]) => [id(c), Math.floor(v.vu / MIN_MS), v.statut] as const,
  );
  const i = etat.illisibles.map((c) => id(c));
  return {
    v: 2,
    c: etat.curseur,
    t,
    p,
    h,
    i,
    d: etat.debut === null ? null : Math.floor(etat.debut / MIN_MS),
    n: etat.cycles,
    e: etat.lotsEnEchec,
  };
}

const estEntier = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0;

/** Relit l'état stocké ; `null` si la forme n'est pas celle attendue (jamais de repli silencieux). */
export function deplierEtat(brut: unknown): EtatLiens | null {
  if (typeof brut !== "object" || brut === null) return null;
  const o = brut as Record<string, unknown>;
  if (o["v"] !== 2 || !Array.isArray(o["t"]) || !Array.isArray(o["p"])) return null;
  const t = o["t"] as unknown[];
  if (!t.every((x) => typeof x === "string")) return null;
  const nom = (n: unknown): string | null =>
    estEntier(n) && typeof t[n] === "string" ? (t[n] as string) : null;
  const pages: Record<string, PageVue> = {};
  for (const l of o["p"] as unknown[]) {
    if (!Array.isArray(l) || l.length !== 4 || !Array.isArray(l[3])) return null;
    const c = nom(l[0]);
    const cibles = (l[3] as unknown[]).map(nom);
    if (c === null || !estEntier(l[1]) || !estEntier(l[2]) || cibles.includes(null)) return null;
    pages[c] = { vu: l[1] * MIN_MS, statut: l[2], cibles: cibles as string[] };
  }
  const hors: Record<string, SondeHorsPlan> = {};
  for (const l of Array.isArray(o["h"]) ? (o["h"] as unknown[]) : []) {
    if (!Array.isArray(l) || l.length !== 3) return null;
    const c = nom(l[0]);
    if (c === null || !estEntier(l[1]) || !estEntier(l[2])) return null;
    hors[c] = { vu: l[1] * MIN_MS, statut: l[2] };
  }
  const illisibles = (Array.isArray(o["i"]) ? (o["i"] as unknown[]) : []).map(nom);
  if (illisibles.includes(null)) return null;
  const curseur = typeof o["c"] === "string" ? o["c"] : null;
  return {
    curseur,
    pages,
    hors,
    illisibles: illisibles as string[],
    debut: estEntier(o["d"]) ? o["d"] * MIN_MS : null,
    cycles: estEntier(o["n"]) ? o["n"] : 0,
    lotsEnEchec: estEntier(o["e"]) ? o["e"] : 0,
  };
}

export interface StockageEtatLiens {
  /** Forme compacte telle qu'écrite ; `null` = rien d'écrit encore. */
  readonly lire: () => Promise<unknown>;
  readonly ecrire: (etat: EtatCompact) => Promise<void>;
}

/** `statut` = code HTTP de la page, 3xx et 4xx compris ; une page illisible (réseau, 5xx) rend `null`. */
export interface LecturePage {
  readonly statut: number;
  readonly liens: readonly string[];
}

/** Au-delà de cette part de lectures ratées, le lot est retenté (curseur gardé). */
export const SEUIL_ECHEC_LOT = 0.5;
/** Un lot retenté autant de fois d'affilée est enfin dépassé : une page cassée ne bloque pas la rotation. */
export const LOTS_ECHEC_MAX = 3;
/** Cibles hors plan sondées par passage au plus. */
export const SONDES_HORS_PAR_PASSAGE = 60;

/** Passages nécessaires pour lire tout le plan une fois. */
export function passagesNecessaires(taillePlan: number, taille: number = TAILLE_LOT): number {
  return Math.ceil(taillePlan / taille);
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
  /** `null` tant que tout le plan n'a pas été essayé : une orpheline peut n'être liée que d'une page non lue. */
  readonly orphelines: number | null;
  /** `null` si le graphe est partiel (plan non fini ou pages illisibles) ou si la racine n'est pas lue. */
  readonly profondeurSup3: number | null;
  readonly versRedirection: number;
  readonly versErreur: number;
  /** Cibles hors plan citées mais pas encore sondées (non comptées ci-dessus). */
  readonly horsNonSondees: number;
  /** Pages du plan essayées et restées illisibles. */
  readonly illisibles: number;
  /** Vrai si des pages illisibles (ou un plan non fini) rendent le résultat incomplet. */
  readonly partiel: boolean;
}

/**
 * Analyse du graphe ACCUMULÉ sur les pages du plan déjà lues. Racines : « /fr » puis « / ».
 * Les cibles hors plan sont comptées d'après leur sonde (`hors`), jamais d'après `pages`.
 */
export function analyserMaillage(
  plan: ReadonlyArray<string>,
  pages: Readonly<Record<string, PageVue>>,
  hors: Readonly<Record<string, SondeHorsPlan>> = {},
  illisibles: readonly string[] = [],
): ResumeMaillage {
  const dansPlan = new Set(plan);
  const lues = [...dansPlan].filter((c) => pages[c] !== undefined);
  const nonLues = [...dansPlan].filter((c) => pages[c] === undefined);
  const essayees = new Set(illisibles);
  const toutEssaye = nonLues.every((c) => essayees.has(c));
  const nbIllisibles = nonLues.filter((c) => essayees.has(c)).length;
  const entrants = new Set<string>();
  for (const c of lues) {
    for (const t of pages[c]?.cibles ?? []) if (t !== c) entrants.add(t);
  }
  const racine = ["/fr", "/"].find((r) => pages[r] !== undefined && dansPlan.has(r)) ?? null;
  const partiel = !toutEssaye || nbIllisibles > 0;
  const orphelines = toutEssaye
    ? lues.filter((c) => c !== racine && !entrants.has(c)).length
    : null;

  let profondeurSup3: number | null = null;
  if (racine !== null && !partiel) {
    profondeurSup3 = 0;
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
  const horsVues = new Set<string>();
  for (const c of lues) {
    for (const t of new Set(pages[c]?.cibles ?? [])) {
      const s = dansPlan.has(t) ? pages[t]?.statut : hors[t]?.statut;
      if (!dansPlan.has(t) && s === undefined) horsVues.add(t);
      if (s === undefined) continue;
      if (s >= 300 && s < 400) versRedirection++;
      else if (s >= 400 && s < 500) versErreur++;
    }
  }
  return {
    lues: lues.length,
    orphelines,
    profondeurSup3,
    versRedirection,
    versErreur,
    horsNonSondees: horsVues.size,
    illisibles: nbIllisibles,
    partiel,
  };
}

export type IssuePassageLiens =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly traitees: number;
      readonly illisibles: number;
      readonly cycleBoucle: boolean;
      /** Faux si trop de lectures ont échoué : le lot sera retenté, le curseur n'a pas bougé. */
      readonly curseurAvance: boolean;
      /** Vrai si l'arrêt du worker a coupé le lot : les pages lues sont écrites, la suite reste à faire. */
      readonly interrompu: boolean;
      readonly sondesHors: number;
      readonly resume: ResumeMaillage;
      readonly couverture: Couverture;
      readonly alerte: AlerteCouvertureLiens | null;
    };

async function lire(
  f: (c: string) => Promise<LecturePage | null>,
  chemin: string,
): Promise<LecturePage | null> {
  try {
    return await f(chemin);
  } catch {
    return null; // un message d'erreur réseau peut porter une URL : jamais relayé
  }
}

export async function passageLiens(deps: {
  readonly lirePlan: () => Promise<ReadonlyArray<string> | null>;
  readonly lirePage: (chemin: string) => Promise<LecturePage | null>;
  readonly stockage: StockageEtatLiens;
  readonly maintenant?: () => number;
  readonly taille?: number;
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** Vrai dès que le worker s'arrête : lu avant chaque page. */
  readonly arretDemande?: (() => boolean) | undefined;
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
    const brut = await deps.stockage.lire();
    if (brut !== null && brut !== undefined) {
      const lu = deplierEtat(brut);
      if (lu === null) return { issue: "saute", motif: "etat_illisible" };
      etat = lu;
    }
  } catch {
    return { issue: "saute", motif: "etat_illisible" }; // sans curseur, on ne repart pas à zéro à l'aveugle
  }

  const t0 = maintenant();
  const prevu = lotSuivant(plan, etat.curseur, deps.taille);
  const pages: Record<string, PageVue> = { ...etat.pages };
  const lues = new Set<string>();
  const echecs: string[] = [];
  const lot: string[] = [];
  let interrompu = false;
  for (const chemin of prevu.lot) {
    if (deps.arretDemande?.()) {
      interrompu = true;
      break;
    }
    lot.push(chemin);
    const lecture = await lire(deps.lirePage, chemin);
    if (!lecture) {
      echecs.push(chemin); // non lue : ni « vue », ni comptée dans la couverture
      continue;
    }
    pages[chemin] = {
      vu: maintenant(),
      statut: lecture.statut,
      cibles: [...new Set(lecture.liens)],
    };
    lues.add(chemin);
  }
  // Lot coupé : le curseur s'arrête à la dernière page essayée (inchangé si aucune ne l'a été).
  const curseurSuivant = interrompu ? (lot[lot.length - 1] ?? etat.curseur) : prevu.curseurSuivant;
  // Pages relues avec succès : plus illisibles (sans suppression dans le Set).
  const illisiblesSet = new Set(etat.illisibles.filter((c) => !lues.has(c)));

  // Trop d'échecs : le lot est retenté, le curseur ne bouge pas (sauf après LOTS_ECHEC_MAX essais).
  const lotRetente =
    echecs.length > lot.length * SEUIL_ECHEC_LOT && etat.lotsEnEchec + 1 < LOTS_ECHEC_MAX;
  if (!lotRetente) for (const c of echecs) illisiblesSet.add(c);

  const dansPlan = new Set(plan);
  // Pages sorties du plan : retirées, l'état ne grossit pas sans fin.
  for (const c of Object.keys(pages)) if (!dansPlan.has(c)) delete pages[c];

  // Cibles hors plan : sondées à part (3xx / 4xx gardés), jamais mêlées aux pages du plan.
  const hors: Record<string, SondeHorsPlan> = { ...etat.hors };
  let sondesHors = 0;
  if (!lotRetente) {
    const limite = t0 - FENETRE_COUVERTURE_MS;
    const citees = new Set<string>();
    for (const c of lot)
      for (const t of pages[c]?.cibles ?? []) if (!dansPlan.has(t)) citees.add(t);
    const aSonder = [...citees]
      .filter((t) => (hors[t]?.vu ?? -Infinity) < limite)
      .slice(0, SONDES_HORS_PAR_PASSAGE);
    for (const t of aSonder) {
      if (deps.arretDemande?.()) {
        interrompu = true;
        break;
      }
      const lecture = await lire(deps.lirePage, t);
      sondesHors++;
      if (lecture) hors[t] = { vu: maintenant(), statut: lecture.statut };
    }
  }
  // Sondes retirées seulement quand plus aucune page lue ne cite la cible.
  const citeesPartout = new Set<string>();
  for (const p of Object.values(pages)) for (const t of p.cibles) citeesPartout.add(t);
  for (const c of Object.keys(hors)) if (dansPlan.has(c) || !citeesPartout.has(c)) delete hors[c];

  const fin = !lotRetente && lot.length === prevu.lot.length && curseurSuivant === null;
  const prochain: EtatLiens = {
    curseur: lotRetente ? etat.curseur : curseurSuivant,
    pages,
    hors,
    illisibles: [...illisiblesSet].filter((c) => dansPlan.has(c)),
    debut: etat.debut ?? t0,
    cycles: etat.cycles + (fin ? 1 : 0),
    // Un lot coupé ne change pas le compte des essais ratés.
    lotsEnEchec: interrompu ? etat.lotsEnEchec : lotRetente ? etat.lotsEnEchec + 1 : 0,
  };
  try {
    await deps.stockage.ecrire(compacterEtat(prochain));
  } catch {
    return { issue: "saute", motif: "etat_non_ecrit" };
  }
  const maintenantFin = maintenant();
  const couverture = lireCouverture(plan, pages, maintenantFin);
  return {
    issue: "fait",
    traitees: lot.length - echecs.length,
    illisibles: echecs.length,
    cycleBoucle: fin,
    curseurAvance: !lotRetente,
    interrompu,
    sondesHors,
    resume: analyserMaillage(plan, pages, hors, prochain.illisibles),
    couverture,
    alerte: alerteCouverture(couverture, {
      cycleTermine: prochain.cycles >= 1,
      ageMs: maintenantFin - (prochain.debut ?? maintenantFin),
    }),
  };
}
