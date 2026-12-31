// Section « En panne » de « À relire » : les générations en échec ou mises de côté récemment.
// Lecture par l'action EXISTANTE `listJobs({ echecsRecents: true })`, soit le même filtre que le
// compteur de la cloche. Une lecture en panne donne « indisponible », jamais zéro.

import "server-only";
import { listJobs, type JobRow } from "@/server/actions/content-gen/jobs";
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

function ligne(j: JobRow): LigneEnPanne {
  return {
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

export async function lireEnPanne(page: number): Promise<EnPanne> {
  try {
    const r = await listJobs({ echecsRecents: true, page });
    return {
      indisponible: false,
      lignes: r.rows.map(ligne),
      total: r.total,
      page: r.page,
      pages: r.totalPages,
    };
  } catch {
    return { indisponible: true };
  }
}
