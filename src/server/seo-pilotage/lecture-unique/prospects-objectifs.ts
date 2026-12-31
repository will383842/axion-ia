/**
 * Lecture de la carte « Prospects » (G1) : conversions par page d'arrivée × objectif × canal, relevées
 * par la tâche `sources-site` dans l'instantané `seo:sources-site`. LECTURE SEULE, aucune requête
 * Plausible ici (la source unique des visites reste `sources-site/plausible.ts`).
 *
 * Un relevé absent ou éteint donne `indisponible` avec son motif, jamais zéro ; un relevé plus vieux
 * que `PEREMPTION_OBJECTIFS_JOURS` est marqué `perime` (cadence quotidienne × 2).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  CLE_INSTANTANE_SOURCES_SITE,
  objectifsDeLInstantane,
  type JourObjectif,
  type LigneObjectifArrivee,
} from "../sources-site";
import { phraseEchecLecture } from "../sources-site/cause-lecture";
import { codeCauseEchec, phraseCause } from "../ecran/cause-echec";

export const PEREMPTION_OBJECTIFS_JOURS = 2;
const MS_JOUR = 86_400_000;
/** Pages montrées par objectif dans la carte. */
export const PAGES_PAR_OBJECTIF = 8;

export interface ObjectifProspects {
  readonly objectif: string;
  /** Visiteurs ayant atteint l'objectif sur 28 jours, toutes pages d'arrivée. */
  readonly total: number;
  readonly google: number;
  readonly bing: number;
  readonly ia: number;
  readonly direct: number;
  readonly autres: number;
  /** Les pages d'arrivée qui en amènent le plus (bornées). */
  readonly pages: ReadonlyArray<LigneObjectifArrivee>;
  /** Conversions par jour sur 28 jours, du plus ancien au plus récent ; `null` si non relevées. */
  readonly parJour: ReadonlyArray<number> | null;
}

export type ProspectsObjectifs =
  | {
      readonly etat: "ok";
      readonly calculeLe: string;
      readonly perime: boolean;
      readonly tronque: boolean;
      readonly objectifs: ReadonlyArray<ObjectifProspects>;
    }
  | {
      readonly etat: "indisponible";
      readonly raison: string;
      /** La raison exacte de l'échec, en une phrase fixe. */
      readonly detail?: string;
    };

export function construireProspectsObjectifs(
  instantane: unknown,
  maintenant: Date,
): ProspectsObjectifs {
  const r = objectifsDeLInstantane(instantane);
  if (r.statut === "indisponible") {
    const detail = phraseEchecLecture("detail" in r ? r.detail : undefined);
    return { etat: "indisponible", raison: r.raison, ...(detail ? { detail } : {}) };
  }
  const calcule =
    instantane && typeof instantane === "object"
      ? (instantane as { calculeLe?: unknown }).calculeLe
      : undefined;
  const t = typeof calcule === "string" ? Date.parse(calcule) : Number.NaN;
  const perime = Number.isNaN(t) || maintenant.getTime() - t > PEREMPTION_OBJECTIFS_JOURS * MS_JOUR;
  const jours: ReadonlyArray<JourObjectif> | null = r.jours;
  const objectifs = r.objectifs.map((objectif): ObjectifProspects => {
    const lignes = r.lignes.filter((l) => l.objectif === objectif);
    const somme = (k: "google" | "bing" | "ia" | "direct" | "autres" | "conversions"): number =>
      lignes.reduce((s, l) => s + l[k], 0);
    return {
      objectif,
      total: somme("conversions"),
      google: somme("google"),
      bing: somme("bing"),
      ia: somme("ia"),
      direct: somme("direct"),
      autres: somme("autres"),
      pages: lignes.slice(0, PAGES_PAR_OBJECTIF),
      parJour:
        jours === null
          ? null
          : jours.filter((j) => j.objectif === objectif).map((j) => j.conversions),
    };
  });
  return {
    etat: "ok",
    calculeLe: Number.isNaN(t) ? "" : new Date(t).toISOString(),
    perime,
    tronque: r.tronque,
    objectifs,
  };
}

export async function lireProspectsObjectifs(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date,
): Promise<ProspectsObjectifs | null> {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({
      where: { key: CLE_INSTANTANE_SOURCES_SITE },
      select: { value: true },
    });
    if (!ligne) return { etat: "indisponible", raison: "instantane_absent" };
    return construireProspectsObjectifs(ligne.value, maintenant);
  } catch (err) {
    // Cause de la lecture en base, prise dans la liste fermée des causes d'échec.
    const brut = err instanceof Error ? err.message : String(err);
    return {
      etat: "indisponible",
      raison: "lecture_base",
      detail: `${phraseCause(codeCauseEchec(brut))}.`,
    };
  }
}
