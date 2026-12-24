/**
 * Tendances d'indexation (lot 29) : relevé HEBDOMADAIRE des sitemaps déclarés et du nombre de
 * pages par motif d'exclusion, avec alerte si un motif grossit de plus de 20 % en une semaine.
 * Éteint par défaut (`TENDANCES_INDEXATION_ENABLED=true`). Aucune migration : l'historique
 * (12 points au plus) vit dans `ContentGenConfig`, clé `seo:tendances-indexation`.
 * Journaux : des compteurs seulement, jamais un chemin ni une URL. Source absente : « indisponible ».
 */
import { enregistrerPoint } from "../series/ecrire";
import type { PrismaClient } from "../../../../prisma/generated/client";
import type {
  GscSitemap,
  GscSitemapsEtat,
} from "../adaptateur/axion-server-content-gen-seo-gsc-client";
import { classerCouverture } from "./indexation";
import { motifsJourActif } from "../motifs/compte-jour";

export const CLE_TENDANCES_INDEXATION = "seo:tendances-indexation";
export const POINTS_MAX = 12;
export const SEUIL_CROISSANCE = 0.2;
/** Sous cet écart absolu, un motif qui « grossit » n'est que du bruit. */
export const ECART_MIN_PAGES = 5;
/** Garde-fou, pas un échantillon (l'ancienne limite de 5 000 tronquait les comptes en silence, K5). */
const LIMITE_LIGNES = 200_000;

export interface ResumeSitemap {
  readonly chemin: string;
  readonly erreurs: number | null;
  readonly avertissements: number | null;
  readonly soumises: number | null;
  readonly derniereLecture: string | null;
}
export interface PointTendance {
  readonly jour: string;
  readonly sitemaps: ReadonlyArray<ResumeSitemap> | "indisponible";
  readonly motifs: Readonly<Record<string, number>> | "indisponible";
}
export interface AlerteMotif {
  readonly motif: string;
  readonly avant: number;
  readonly apres: number;
}
export interface HistoriqueTendances {
  readonly points: ReadonlyArray<PointTendance>;
  readonly alertes: ReadonlyArray<AlerteMotif>;
}

export function tendancesActives(env: Readonly<Record<string, string | undefined>>): boolean {
  return env["TENDANCES_INDEXATION_ENABLED"] === "true";
}

/** Motifs dont l'effectif croît de plus de 20 % (et d'au moins 5 pages) d'un point au suivant. */
export function alertesMotifs(
  avant: Readonly<Record<string, number>> | null,
  apres: Readonly<Record<string, number>> | null,
  /** Écart absolu minimal ; P-mesure-4 passe 50 pour ses alertes de valeur. */
  ecartMin: number = ECART_MIN_PAGES,
): AlerteMotif[] {
  if (!avant || !apres) return [];
  const sortie: AlerteMotif[] = [];
  for (const [motif, n] of Object.entries(apres)) {
    const a = avant[motif];
    if (a === undefined || a <= 0) continue;
    if (n - a >= ecartMin && n > a * (1 + SEUIL_CROISSANCE)) {
      sortie.push({ motif, avant: a, apres: n });
    }
  }
  return sortie.sort((x, y) => x.motif.localeCompare(y.motif));
}

/**
 * Une seule alerte pour un même fait (K5) : quand les motifs QUOTIDIENS sont allumés, la tendance
 * hebdomadaire ne signale plus la hausse de +20 % (la tâche `motifs-jour` s'en charge).
 */
export function alertesTendanceEffectives(
  avant: Readonly<Record<string, number>> | null,
  apres: Readonly<Record<string, number>> | null,
  env: Readonly<Record<string, string | undefined>>,
): AlerteMotif[] {
  return motifsJourActif(env) ? [] : alertesMotifs(avant, apres);
}

function resumerSitemaps(l: ReadonlyArray<GscSitemap>): ResumeSitemap[] {
  return l.map((s) => {
    const soumises = s.contenus.reduce<number | null>(
      (t, c) => (typeof c.soumises === "number" ? (t ?? 0) + c.soumises : t),
      null,
    );
    return {
      chemin: s.chemin,
      erreurs: s.erreurs,
      avertissements: s.avertissements,
      soumises,
      derniereLecture: s.derniereLecture,
    };
  });
}

function lirePoints(v: unknown): PointTendance[] {
  const p = (v as { points?: unknown } | null)?.points;
  return Array.isArray(p) ? (p as PointTendance[]) : [];
}

export type IssueTendances =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly alertes: number };

export async function tacheTendancesIndexation(deps: {
  readonly prisma: Pick<PrismaClient, "contentGenConfig" | "gscInspection">;
  readonly lister: () => Promise<{ etat: GscSitemapsEtat; sitemaps?: GscSitemap[] }>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
}): Promise<IssueTendances> {
  const env = deps.env ?? process.env;
  if (!tendancesActives(env)) return { issue: "saute", motif: "tendances_eteint" };
  const jour = (deps.maintenant?.() ?? new Date()).toISOString().slice(0, 10);

  let sitemaps: PointTendance["sitemaps"] = "indisponible";
  try {
    const r = await deps.lister();
    if (r.etat === "ok" && r.sitemaps) sitemaps = resumerSitemaps(r.sitemaps);
  } catch {
    sitemaps = "indisponible";
  }

  let motifs: PointTendance["motifs"] = "indisponible";
  try {
    const lignes = await deps.prisma.gscInspection.findMany({
      orderBy: [{ chemin: "asc" }, { inspecteLe: "desc" }],
      distinct: ["chemin"],
      take: LIMITE_LIGNES,
      select: { verdict: true, couverture: true },
    });
    // Aucune inspection : ce n'est pas « 0 page en exclusion », c'est une source vide.
    if (lignes.length > 0) {
      const m: Record<string, number> = {};
      for (const l of lignes) {
        const c = classerCouverture(l.verdict, l.couverture);
        m[c] = (m[c] ?? 0) + 1;
      }
      motifs = m;
    }
  } catch {
    motifs = "indisponible";
  }

  let anciens: PointTendance[] = [];
  try {
    const ligne = await deps.prisma.contentGenConfig.findUnique({
      where: { key: CLE_TENDANCES_INDEXATION },
    });
    anciens = lirePoints(ligne?.value);
  } catch {
    anciens = [];
  }
  const precedent = anciens.at(-1)?.motifs;
  const alertes = alertesTendanceEffectives(
    typeof precedent === "object" && precedent !== null ? precedent : null,
    typeof motifs === "object" ? motifs : null,
    env,
  );
  const points = [...anciens, { jour, sitemaps, motifs }].slice(-POINTS_MAX);
  const valeur = JSON.parse(JSON.stringify({ points, alertes })) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_TENDANCES_INDEXATION },
    create: {
      key: CLE_TENDANCES_INDEXATION,
      value: valeur,
      description: "Tendances d'indexation : sitemaps et motifs d'exclusion, hebdomadaire (lot 29)",
    },
    update: { value: valeur },
  });
  await enregistrerPoint(
    deps.prisma,
    "tendances-indexation",
    { sitemaps, motifs },
    new Date(`${jour}T00:00:00Z`),
    env,
  );
  return { issue: "fait", alertes: alertes.length };
}
