/**
 * Lectures de l'onglet « IA et Bing » (lot C6 du plan I, 2026-12-07) : visites des robots d'IA
 * (`RobotIaJour`), Bing par page et par semaine (`BingPageSemaine`), envois IndexNow par jour
 * (journal `indexnow_ping`).
 *
 * LECTURE SEULE. Chaque lecture rend `null` si la source est illisible (jamais 0). Les
 * constructeurs `construire…` sont PURS : un test les couvre sans base. Une série sans relevé
 * donne `etat: "vide"`, et un dernier relevé trop ancien donne `perime: true` — jamais un faux vert.
 */

import {
  tauxCitation,
  type TauxCitation,
} from "../adaptateur/axion-server-content-gen-seo-panel-geo-moteurs-taux";

const MS_JOUR = 86_400_000;
export const JOURS_ROBOTS = 28;
export const SEMAINES_BING = 12;
export const JOURS_INDEXNOW = 30;
/** Au-delà de ce nombre de jours sans relevé robots, la série est périmée (tâche quotidienne × 2). */
export const PEREMPTION_ROBOTS_JOURS = 2;
/**
 * Bing : tâche hebdomadaire × 2 = 14 jours, plus les 7 jours de la semaine relevée (la clé d'une
 * semaine est son lundi, et le relevé n'existe qu'après sa fin) = 21 jours depuis ce lundi.
 */
export const PEREMPTION_BING_JOURS = 21;
/** Lignes lues au plus par source. Atteinte : la lecture est signalée `tronque` (jamais présentée complète). */
export const LIMITE_LIGNES = 20_000;

const jourIso = (t: number): string => new Date(t).toISOString().slice(0, 10);
const debutJour = (iso: string): number => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

export interface PrismaIaBing {
  readonly robotIaJour: { findMany(a: unknown): Promise<unknown[]> };
  readonly bingPageSemaine: { findMany(a: unknown): Promise<unknown[]> };
  readonly generationLog: { findMany(a: unknown): Promise<unknown[]> };
}

/* ───────────────────────────── Robots d'IA ───────────────────────────── */

export interface LigneRobotLue {
  readonly date: Date;
  readonly robot: string;
  readonly famille: string;
  readonly nombre: number;
}

export interface RobotsIa {
  readonly etat: "ok" | "vide";
  /** Les `JOURS_ROBOTS` jours finis, du plus ancien au plus récent (AAAA-MM-JJ). */
  readonly jours: ReadonlyArray<string>;
  /** Visites par jour, même longueur que `jours` ; un jour sans ligne vaut `NaN` (coupure), pas 0. */
  readonly parJour: ReadonlyArray<number>;
  readonly total: number;
  readonly parRobot: ReadonlyArray<{
    readonly robot: string;
    readonly famille: string;
    readonly total: number;
  }>;
  readonly dernierReleve: string | null;
  readonly perime: boolean;
  /** Vrai si la limite de lignes lues est atteinte : les jours les plus anciens peuvent être sous-comptés. */
  readonly tronque?: boolean;
}

export function construireRobotsIa(
  lignes: ReadonlyArray<LigneRobotLue>,
  maintenant: Date,
): RobotsIa {
  const fin = debutJour(jourIso(maintenant.getTime())); // aujourd'hui 00:00, exclu (jour pas fini)
  const jours = Array.from({ length: JOURS_ROBOTS }, (_, i) =>
    jourIso(fin - (JOURS_ROBOTS - i) * MS_JOUR),
  );
  const index = new Map(jours.map((j, i) => [j, i]));
  const parJour: number[] = jours.map(() => Number.NaN);
  const robots = new Map<string, { robot: string; famille: string; total: number }>();
  let dernier: string | null = null;
  let total = 0;
  for (const l of lignes) {
    const j = jourIso(l.date.getTime());
    const i = index.get(j);
    if (i === undefined) continue;
    parJour[i] = (Number.isNaN(parJour[i]!) ? 0 : parJour[i]!) + l.nombre;
    total += l.nombre;
    const r = robots.get(l.robot) ?? { robot: l.robot, famille: l.famille, total: 0 };
    r.total += l.nombre;
    robots.set(l.robot, r);
    if (dernier === null || j > dernier) dernier = j;
  }
  const parRobot = [...robots.values()].sort(
    (a, b) => b.total - a.total || a.robot.localeCompare(b.robot),
  );
  const perime = dernier === null || fin - debutJour(dernier) > PEREMPTION_ROBOTS_JOURS * MS_JOUR;
  return {
    etat: dernier === null ? "vide" : "ok",
    jours,
    parJour,
    total,
    parRobot,
    dernierReleve: dernier,
    perime,
  };
}

export async function lireRobotsIa(
  prisma: Pick<PrismaIaBing, "robotIaJour">,
  maintenant: Date,
): Promise<RobotsIa | null> {
  try {
    const depuis = new Date(debutJour(jourIso(maintenant.getTime())) - JOURS_ROBOTS * MS_JOUR);
    const lignes = (await prisma.robotIaJour.findMany({
      where: { date: { gte: depuis } },
      select: { date: true, robot: true, famille: true, nombre: true },
      orderBy: { date: "desc" },
      take: LIMITE_LIGNES,
    })) as LigneRobotLue[];
    return { ...construireRobotsIa(lignes, maintenant), tronque: lignes.length >= LIMITE_LIGNES };
  } catch {
    return null;
  }
}

/* ───────────────────────────── Bing par page ───────────────────────────── */

export interface LigneBingLue {
  readonly semaine: Date;
  readonly page: string;
  readonly clics: number;
  readonly impressions: number;
  readonly positionSum: number;
}

export interface BingSemaines {
  readonly etat: "ok" | "vide";
  /** Lundis, du plus ancien au plus récent. */
  readonly semaines: ReadonlyArray<string>;
  readonly clics: ReadonlyArray<number>;
  readonly impressions: ReadonlyArray<number>;
  /** Pages de la dernière semaine relevée, par clics puis affichages. */
  readonly pages: ReadonlyArray<{
    readonly page: string;
    readonly clics: number;
    readonly impressions: number;
    /** `null` si aucune impression : la position n'est pas mesurable. */
    readonly position: number | null;
  }>;
  readonly derniereSemaine: string | null;
  readonly perime: boolean;
  /** Vrai si la limite de lignes lues est atteinte : les semaines les plus anciennes peuvent être sous-comptées. */
  readonly tronque?: boolean;
}

export function construireBingSemaines(
  lignes: ReadonlyArray<LigneBingLue>,
  maintenant: Date,
  maxPages = 10,
): BingSemaines {
  const parSemaine = new Map<string, LigneBingLue[]>();
  for (const l of lignes) {
    const s = jourIso(l.semaine.getTime());
    const a = parSemaine.get(s) ?? [];
    a.push(l);
    parSemaine.set(s, a);
  }
  // Les semaines non relevées entre deux semaines relevées sont ajoutées SANS valeur (`NaN` = coupure
  // dans la courbe, comme les jours sans relevé des robots) : jamais deux points reliés par-dessus un trou.
  const relevees = [...parSemaine.keys()].sort();
  const toutes: string[] = [];
  relevees.forEach((cle, i) => {
    toutes.push(cle);
    const suivante = relevees[i + 1];
    if (suivante === undefined) return;
    for (let t = debutJour(cle) + 7 * MS_JOUR; t < debutJour(suivante); t += 7 * MS_JOUR) {
      toutes.push(jourIso(t));
    }
  });
  const semaines = toutes.slice(-SEMAINES_BING);
  const somme = (s: string, f: (l: LigneBingLue) => number): number => {
    const l = parSemaine.get(s);
    return l === undefined ? Number.NaN : l.reduce((t, x) => t + f(x), 0);
  };
  const derniere = semaines.length > 0 ? semaines[semaines.length - 1]! : null;
  const pages =
    derniere === null
      ? []
      : [...(parSemaine.get(derniere) ?? [])]
          .sort((a, b) => b.clics - a.clics || b.impressions - a.impressions)
          .slice(0, maxPages)
          .map((l) => ({
            page: l.page,
            clics: l.clics,
            impressions: l.impressions,
            position: l.impressions > 0 ? l.positionSum / l.impressions : null,
          }));
  return {
    etat: derniere === null ? "vide" : "ok",
    semaines,
    clics: semaines.map((s) => somme(s, (l) => l.clics)),
    impressions: semaines.map((s) => somme(s, (l) => l.impressions)),
    pages,
    derniereSemaine: derniere,
    perime:
      derniere === null ||
      debutJour(jourIso(maintenant.getTime())) - debutJour(derniere) >
        PEREMPTION_BING_JOURS * MS_JOUR,
  };
}

export async function lireBingSemaines(
  prisma: Pick<PrismaIaBing, "bingPageSemaine">,
  maintenant: Date,
): Promise<BingSemaines | null> {
  try {
    const depuis = new Date(maintenant.getTime() - SEMAINES_BING * 7 * MS_JOUR);
    const lignes = (await prisma.bingPageSemaine.findMany({
      where: { semaine: { gte: depuis } },
      select: { semaine: true, page: true, clics: true, impressions: true, positionSum: true },
      orderBy: { semaine: "desc" },
      take: LIMITE_LIGNES,
    })) as LigneBingLue[];
    return {
      ...construireBingSemaines(lignes, maintenant),
      tronque: lignes.length >= LIMITE_LIGNES,
    };
  } catch {
    return null;
  }
}

/* ───────────────────────────── IndexNow ───────────────────────────── */

export interface LigneIndexNowLue {
  readonly timestamp: Date;
  readonly level: string;
}

export interface IndexNowJours {
  readonly etat: "ok" | "vide";
  readonly jours: ReadonlyArray<string>;
  /** Envois enfilés par jour (0 = aucun envoi ce jour-là : le journal existe, c'est un vrai zéro). */
  readonly envois: ReadonlyArray<number>;
  /** Envois non enfilés (clé absente, Redis indisponible…) par jour. */
  readonly echecs: ReadonlyArray<number>;
  readonly totalEnvois: number;
  readonly totalEchecs: number;
  /** Dernier jour avec au moins un envoi parti (AAAA-MM-JJ), `null` s'il n'y en a aucun. */
  readonly dernierEnvoi: string | null;
  /** Vrai si la limite de lignes lues est atteinte : les jours les plus anciens peuvent être sous-comptés. */
  readonly tronque?: boolean;
}

export function construireIndexNowJours(
  lignes: ReadonlyArray<LigneIndexNowLue>,
  maintenant: Date,
): IndexNowJours {
  const fin = debutJour(jourIso(maintenant.getTime())) + MS_JOUR; // aujourd'hui inclus
  const jours = Array.from({ length: JOURS_INDEXNOW }, (_, i) =>
    jourIso(fin - (JOURS_INDEXNOW - i) * MS_JOUR),
  );
  const index = new Map(jours.map((j, i) => [j, i]));
  const envois = jours.map(() => 0);
  const echecs = jours.map(() => 0);
  let n = 0;
  let dernierEnvoi: string | null = null;
  for (const l of lignes) {
    const i = index.get(jourIso(l.timestamp.getTime()));
    if (i === undefined) continue;
    n += 1;
    if (l.level === "error" || l.level === "warn") echecs[i]! += 1;
    else {
      envois[i]! += 1;
      const j = jours[i]!;
      if (dernierEnvoi === null || j > dernierEnvoi) dernierEnvoi = j;
    }
  }
  return {
    etat: n === 0 ? "vide" : "ok",
    jours,
    envois,
    echecs,
    totalEnvois: envois.reduce((a, b) => a + b, 0),
    totalEchecs: echecs.reduce((a, b) => a + b, 0),
    dernierEnvoi,
  };
}

export async function lireIndexNowJours(
  prisma: Pick<PrismaIaBing, "generationLog">,
  maintenant: Date,
): Promise<IndexNowJours | null> {
  try {
    const depuis = new Date(debutJour(jourIso(maintenant.getTime())) - JOURS_INDEXNOW * MS_JOUR);
    const lignes = (await prisma.generationLog.findMany({
      where: { step: "indexnow_ping", timestamp: { gte: depuis } },
      select: { timestamp: true, level: true },
      orderBy: { timestamp: "desc" },
      take: LIMITE_LIGNES,
    })) as LigneIndexNowLue[];
    return {
      ...construireIndexNowJours(lignes, maintenant),
      tronque: lignes.length >= LIMITE_LIGNES,
    };
  } catch {
    return null;
  }
}

/* ───────────────────────── Relevé Bing quotidien (P-bing-5) ───────────────────────── */

export interface LigneMotifLue {
  readonly date: Date;
  readonly motif: string;
  readonly nombre: number;
}

export interface ReleveBingEcran {
  readonly etat: "ok" | "vide";
  readonly dernierReleve: string | null;
  readonly perime: boolean;
  /** Valeurs du dernier relevé ; une clé absente = non lue (jamais 0). */
  readonly dernier: Readonly<Record<string, number>>;
  /** Liens entrants : jours relevés, du plus ancien au plus récent. */
  readonly liens: ReadonlyArray<{ readonly jour: string; readonly nombre: number }>;
  /** Dernier relevé des liens trop ancien (relevé élargi arrêté). */
  readonly liensPerimes?: boolean;
  /** Plus grand quota restant du jour relevé sur 14 jours ; `null` = aucun. */
  readonly quotaVuMax?: number | null;
}

export const JOURS_RELEVE_BING = 90;

export function construireReleveBing(
  toutes: ReadonlyArray<LigneMotifLue>,
  maintenant: Date,
): ReleveBingEcran {
  // Les compteurs du médecin (P-bing-6) sont des actions, pas une lecture : ils ne datent rien.
  const lignes = toutes.filter((l) => !l.motif.startsWith("medecin_"));
  // `cle_refusee` n'est pas une lecture : elle ne date rien et ne rend rien frais.
  const jours = lignes
    .filter((l) => l.motif !== "cle_refusee")
    .map((l) => jourIso(l.date.getTime()))
    .sort();
  const dernierReleve = jours[jours.length - 1] ?? null;
  const dernier: Record<string, number> = {};
  for (const l of lignes) {
    if (jourIso(l.date.getTime()) === dernierReleve) dernier[l.motif] = l.nombre;
  }
  // L'état de la clé vaut s'il est récent et pas plus vieux que la dernière lecture.
  const ancien = (j: string) =>
    debutJour(jourIso(maintenant.getTime())) - debutJour(j) > PEREMPTION_ROBOTS_JOURS * MS_JOUR;
  delete dernier["cle_refusee"];
  const cle = lignes
    .filter((l) => l.motif === "cle_refusee")
    .sort((a, b) => b.date.getTime() - a.date.getTime())[0];
  if (cle) {
    const j = jourIso(cle.date.getTime());
    if (!ancien(j) && (dernierReleve === null || j >= dernierReleve)) {
      dernier["cle_refusee"] = cle.nombre;
    }
  }
  const liens = lignes
    .filter((l) => l.motif === "liens_entrants")
    .map((l) => ({ jour: jourIso(l.date.getTime()), nombre: l.nombre }))
    .sort((a, b) => a.jour.localeCompare(b.jour));
  const depuisQuota = jourIso(maintenant.getTime() - 14 * MS_JOUR);
  const quotas = lignes
    .filter((l) => l.motif === "quota_soumission_jour" && jourIso(l.date.getTime()) > depuisQuota)
    .map((l) => l.nombre);
  const dernierLien = liens[liens.length - 1]?.jour;
  return {
    etat: dernierReleve === null ? "vide" : "ok",
    dernierReleve,
    perime: dernierReleve === null || ancien(dernierReleve),
    dernier,
    liens,
    liensPerimes: dernierLien !== undefined && ancien(dernierLien),
    quotaVuMax: quotas.length > 0 ? Math.max(...quotas) : null,
  };
}

export async function lireReleveBing(
  prisma: { readonly seoMotifJour: { findMany(a: never): Promise<unknown[]> } },
  maintenant: Date,
): Promise<ReleveBingEcran | null> {
  try {
    const lignes = (await prisma.seoMotifJour.findMany({
      where: {
        source: "bing_releve",
        date: { gte: new Date(maintenant.getTime() - JOURS_RELEVE_BING * MS_JOUR) },
      },
      select: { date: true, motif: true, nombre: true },
      orderBy: { date: "desc" },
      take: LIMITE_LIGNES,
    } as never)) as LigneMotifLue[];
    return construireReleveBing(lignes, maintenant);
  } catch {
    return null;
  }
}

/* ───────────────────────── Panel IA (P-ia-5) ───────────────────────── */

/** Trois mois : un mois seul (90 réponses par moteur) donne un intervalle trop large pour une tendance. */
export const JOURS_PANEL_IA = 90;
/** Le panel passe du lundi au vendredi : trois jours séparent un vendredi d'un lundi. */
export const PEREMPTION_PANEL_JOURS = 4;
/** Moteurs toujours affichés : sans réponse, « indisponible » (clé absente, jamais 0 %). */
export const MOTEURS_PANEL_IA = ["claude-web-search", "openai", "perplexity", "gemini"] as const;

export interface LignePanelLue {
  readonly date: Date;
  readonly version: string;
  readonly moteur: string;
  readonly presente: boolean;
  readonly marqueCitee: boolean | null;
  readonly faitsExacts: string | null;
}

export interface MoteurPanelIa {
  readonly moteur: string;
  /** Réponses qui citent une page du site, avec lien. */
  readonly citation: TauxCitation | "indisponible";
  /** Réponses qui nomment la marque, parmi celles où c'est mesuré. */
  readonly mention: TauxCitation | "indisponible";
  readonly sansLien: number;
  readonly faitsVrais: number;
  readonly faitsFaux: number;
}

export interface PanelIaEcran {
  readonly etat: "ok" | "vide";
  readonly dernierReleve: string | null;
  readonly perime: boolean;
  readonly moteurs: ReadonlyArray<MoteurPanelIa>;
  readonly tronque?: boolean;
}

export function construirePanelIa(
  toutes: ReadonlyArray<LignePanelLue>,
  maintenant: Date,
): PanelIaEcran {
  const derniere = toutes.reduce<LignePanelLue | null>(
    (a, l) => (a === null || l.date > a.date ? l : a),
    null,
  );
  // Deux versions de la liste ne posent pas les mêmes questions : leurs taux ne se mélangent pas.
  const lignes = toutes.filter((l) => l.version === derniere?.version);
  const autres = [...new Set(lignes.map((l) => l.moteur))].filter(
    (m) => !(MOTEURS_PANEL_IA as ReadonlyArray<string>).includes(m),
  );
  const dernierReleve = derniere === null ? null : jourIso(derniere.date.getTime());
  return {
    etat: derniere === null ? "vide" : "ok",
    dernierReleve,
    perime:
      dernierReleve === null ||
      debutJour(jourIso(maintenant.getTime())) - debutJour(dernierReleve) >
        PEREMPTION_PANEL_JOURS * MS_JOUR,
    moteurs: [...MOTEURS_PANEL_IA, ...autres].map((moteur) => {
      const l = lignes.filter((x) => x.moteur === moteur);
      const mesurees = l.filter((x) => x.marqueCitee !== null);
      const nommees = mesurees.filter((x) => x.marqueCitee === true);
      return {
        moteur,
        citation: tauxCitation(l.filter((x) => x.presente).length, l.length),
        mention: tauxCitation(nommees.length, mesurees.length),
        sansLien: nommees.filter((x) => !x.presente).length,
        faitsVrais: l.filter((x) => x.faitsExacts === "vrai").length,
        faitsFaux: l.filter((x) => x.faitsExacts === "faux").length,
      };
    }),
  };
}

export async function lirePanelIa(
  prisma: { readonly geoPanelReponse: { findMany(a: never): Promise<unknown[]> } },
  maintenant: Date,
): Promise<PanelIaEcran | null> {
  try {
    const lignes = (await prisma.geoPanelReponse.findMany({
      where: { date: { gte: new Date(maintenant.getTime() - JOURS_PANEL_IA * MS_JOUR) } },
      select: {
        date: true,
        version: true,
        moteur: true,
        presente: true,
        marqueCitee: true,
        faitsExacts: true,
      },
      orderBy: { date: "desc" },
      take: LIMITE_LIGNES,
    } as never)) as LignePanelLue[];
    return { ...construirePanelIa(lignes, maintenant), tronque: lignes.length >= LIMITE_LIGNES };
  } catch {
    return null;
  }
}
