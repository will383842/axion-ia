/**
 * Lecture du relevé « IA générative » par l'API (P-gsc-2), pour l'onglet « IA et Bing ».
 * `null` = base illisible ; « vide » = jamais relevé ; une coupe refusée reste « indisponible » :
 * jamais un zéro à sa place.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { CLE_IA_GENERATIVE_API, type ValeurIaApi } from "../ingestion/ia-generative-api";

/** Tâche quotidienne : au-delà de 3 jours sans relevé, c'est périmé. */
const PEREMPTION_MS = 3 * 86_400_000;

export interface TotalIa {
  readonly impressions: number;
  readonly clics: number;
  /** Part dans le total, en %, sur les jours où le total est connu ; `null` si non calculable. */
  readonly partImpressions: number | null;
  readonly partClics: number | null;
}

export type LectureIaApi =
  | { readonly etat: "vide" }
  | {
      readonly etat: "ok";
      readonly perime: boolean;
      readonly valeur: ValeurIaApi;
      /** `null` si la coupe par jour est indisponible. */
      readonly total: TotalIa | null;
    };

const part = (partie: number, total: number): number | null =>
  total > 0 ? Math.round((partie / total) * 1000) / 10 : null;

export function construireIaApi(brut: unknown, maintenant: Date): LectureIaApi {
  const v = brut as ValeurIaApi | null;
  if (!v || typeof v.calculeLe !== "string" || !v.jours || !v.pages || !v.requetes) {
    return { etat: "vide" };
  }
  let total: TotalIa | null = null;
  if (v.jours.etat === "ok") {
    const l = v.jours.lignes;
    const connus = l.filter((j) => j.totalImpressions !== null);
    const somme = <T>(a: ReadonlyArray<T>, f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);
    total = {
      impressions: somme(l, (j) => j.impressions),
      clics: somme(l, (j) => j.clics),
      partImpressions: part(
        somme(connus, (j) => j.impressions),
        somme(connus, (j) => j.totalImpressions ?? 0),
      ),
      partClics: part(
        somme(connus, (j) => j.clics),
        somme(connus, (j) => j.totalClics ?? 0),
      ),
    };
  }
  return {
    etat: "ok",
    perime: maintenant.getTime() - Date.parse(v.calculeLe) > PEREMPTION_MS,
    valeur: v,
    total,
  };
}

export async function lireIaApi(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date,
): Promise<LectureIaApi | null> {
  try {
    const l = await prisma.contentGenConfig.findUnique({ where: { key: CLE_IA_GENERATIVE_API } });
    return construireIaApi(l?.value ?? null, maintenant);
  } catch {
    return null;
  }
}
