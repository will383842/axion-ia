/**
 * Lecture des pages témoins (G6) pour l'onglet « Santé ». LECTURE SEULE : le relevé et la dernière
 * vérification écrits par la tâche (`seo:pages-temoins`, `seo:pages-temoins-verif`).
 *
 * `vide` : aucun relevé encore (tâche éteinte ou pas passée). `perime` : la tâche passe toutes les
 * 20 minutes ; sans vérification depuis `PEREMPTION_VERIF_HEURES` heures, elle ne tourne plus — c'est
 * le seul vrai « périmé » (une version inchangée pendant des jours n'est pas une panne).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  CLE_RELEVE_TEMOINS,
  CLE_VERIF_TEMOINS,
  type Ecart,
  type ReleveTemoins,
  type VerifTemoins,
} from "../pages-temoins/types";

export const PEREMPTION_VERIF_HEURES = 3;
const MS_HEURE = 3_600_000;

export type PagesTemoinsLues =
  | { readonly etat: "vide" }
  | {
      readonly etat: "ok";
      readonly sha: string;
      readonly releveLe: string;
      readonly pagesLues: number;
      readonly perime: boolean;
      readonly verifieLe: string | null;
      /** Comparaison avec la version précédente ; `null` = premier relevé (rien à comparer). */
      readonly comparaison: null | {
        readonly precedentSha: string;
        readonly comparees: number;
        readonly regressions: number;
        readonly titresChanges: number;
        readonly illisibles: number;
        readonly exemples: ReadonlyArray<Ecart>;
        readonly alerte: boolean;
      };
    };

export function construirePagesTemoins(
  releve: unknown,
  verif: unknown,
  maintenant: Date,
): PagesTemoinsLues | null {
  if (releve === null || releve === undefined) return { etat: "vide" };
  const r = releve as Partial<ReleveTemoins>;
  if (
    typeof r.sha !== "string" ||
    typeof r.releveLe !== "string" ||
    !r.pages ||
    typeof r.pages !== "object"
  ) {
    return null;
  }
  const v = verif && typeof verif === "object" ? (verif as Partial<VerifTemoins>) : null;
  const verifieLe = typeof v?.verifieLe === "string" ? v.verifieLe : null;
  const t = verifieLe === null ? Number.NaN : Date.parse(verifieLe);
  const perime = Number.isNaN(t) || maintenant.getTime() - t > PEREMPTION_VERIF_HEURES * MS_HEURE;
  const d = r.dernier;
  return {
    etat: "ok",
    sha: r.sha,
    releveLe: r.releveLe,
    pagesLues: Object.keys(r.pages).length,
    perime,
    verifieLe,
    comparaison: d
      ? {
          precedentSha: d.precedentSha,
          comparees: d.comparaison.comparees,
          regressions: d.comparaison.regressions,
          titresChanges: d.comparaison.parGenre.titre_change,
          illisibles: d.comparaison.illisibles ?? 0,
          exemples: d.comparaison.exemples,
          alerte: d.alerte,
        }
      : null,
  };
}

export async function lirePagesTemoins(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date,
): Promise<PagesTemoinsLues | null> {
  try {
    const [r, v] = await Promise.all([
      prisma.contentGenConfig.findUnique({
        where: { key: CLE_RELEVE_TEMOINS },
        select: { value: true },
      }),
      prisma.contentGenConfig.findUnique({
        where: { key: CLE_VERIF_TEMOINS },
        select: { value: true },
      }),
    ]);
    return construirePagesTemoins(r?.value ?? null, v?.value ?? null, maintenant);
  } catch {
    return null;
  }
}
