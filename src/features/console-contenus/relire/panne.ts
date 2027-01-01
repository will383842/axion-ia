// Section « En panne » de « À relire » : les générations en échec ou mises de côté récemment.
// Lecture par l'action EXISTANTE `listJobs({ echecsRecents: true })`, soit le même filtre que le
// compteur de la cloche. Une lecture en panne donne « indisponible », jamais zéro.

import "server-only";
import { prisma } from "@/lib/prisma";
import { listJobs, type JobRow } from "@/server/actions/content-gen/jobs";
import { PREFIXE_CLE_PLAN_365 } from "@/server/content-gen/plan-365/plan-365";
import { motifCourt } from "@/server/content-gen/queue/motif-affichable";
import { libelleRetenuePorte } from "@/server/content-gen/porte-qualite/libelles";
import { retenueLisible } from "./message";

export interface LigneEnPanne {
  readonly id: string;
  /** `null` : la génération n'a laissé aucun texte. */
  readonly titre: string | null;
  readonly raison: string;
  /** Message technique, replié. */
  readonly detail: string | null;
  readonly le: Date;
  /** Sujet du plan : « Relancer » lui est toujours refusé, il se traite dans Réglages, Rythme. */
  readonly sujetDuPlan: boolean;
}

export type EnPanne =
  | { readonly indisponible: true }
  | {
      readonly indisponible: false;
      readonly lignes: ReadonlyArray<LigneEnPanne>;
      readonly total: number;
      readonly page: number;
      readonly pages: number;
    };

export function raisonLisible(statut: string, message: string | null): string {
  const porte = libelleRetenuePorte(message);
  if (porte) return retenueLisible(porte);
  if (statut === "quarantined_critical") return "Mis de côté par le contrôle qualité.";
  if (statut === "quarantined_factcheck") return "Mis de côté : un fait n'est pas confirmé.";
  return motifCourt(message, statut) ?? "L'écriture de cet article a échoué.";
}

function ligne(j: JobRow, duPlan: ReadonlySet<string>): LigneEnPanne {
  return {
    sujetDuPlan: duPlan.has(j.id),
    id: j.id,
    titre: j.title,
    raison: raisonLisible(j.status, j.errorMessage),
    detail: j.errorMessage ? j.errorMessage.slice(0, 300) : null,
    le: j.dernierEssaiAt ?? j.createdAt,
  };
}

/** `?panne=2` : page de la liste ; toute autre forme donne la première. */
export function lirePagePanne(brut: string | string[] | undefined): number {
  const v = Array.isArray(brut) ? brut[0] : brut;
  return typeof v === "string" && /^\d{1,4}$/.test(v) && Number(v) > 0 ? Number(v) : 1;
}

/** Ids des sujets du plan parmi ces lignes. Illisible : aucun (la relance reste refusée au clic). */
async function sujetsDuPlan(ids: ReadonlyArray<string>): Promise<ReadonlySet<string>> {
  if (ids.length === 0) return new Set();
  try {
    const lignes = await prisma.contentGenJob.findMany({
      where: { id: { in: [...ids] }, idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 } },
      select: { id: true },
    });
    return new Set(lignes.map((l) => l.id));
  } catch {
    return new Set();
  }
}

/** `campagne` : seulement les siens, quelle que soit leur date (le compte de sa fiche). */
export async function lireEnPanne(page: number, campagne?: string): Promise<EnPanne> {
  try {
    const filtre = campagne ? { campaignId: campagne, enPanne: true } : { echecsRecents: true };
    let r = await listJobs({ ...filtre, page });
    // Au-delà de la dernière page : on revient à la dernière.
    if (r.page > r.totalPages) r = await listJobs({ ...filtre, page: r.totalPages });
    const duPlan = await sujetsDuPlan(r.rows.map((j) => j.id));
    return {
      indisponible: false,
      lignes: r.rows.map((j) => ligne(j, duPlan)),
      total: r.total,
      page: r.page,
      pages: r.totalPages,
    };
  } catch {
    return { indisponible: true };
  }
}
