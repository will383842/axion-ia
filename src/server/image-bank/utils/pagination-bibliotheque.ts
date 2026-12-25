/**
 * Pagination de la bibliothèque de la console (banque d'images). Fonctions pures.
 */

import { isValidModule } from "@/server/image-bank/taxonomy";

export const IMAGES_PAR_PAGE = 60;

/** Module des portraits du fondateur (`docs/image-bank/williams/portraits.json`) : hors rubriques publiques. */
const MODULE_PORTRAITS = "portraits";

/** Ordre total : `id` départage les images créées au même instant (import en lot). */
export const ORDRE_BIBLIOTHEQUE = [{ createdAt: "desc" }, { id: "desc" }] satisfies Array<
  Record<string, "desc">
>;

/** Page demandée dans l'adresse. Absente, répétée, non entière ou < 1 : page 1. */
export function lirePageDemandee(brut: string | string[] | undefined): number {
  if (typeof brut !== "string" || !/^[0-9]+$/.test(brut)) return 1;
  return Math.max(1, Number(brut));
}

/**
 * Filtres de l'adresse. Un filtre répété, vide ou illisible est ignoré, jamais transmis à la base : un `module`
 * répété ou avec un octet nul y levait une erreur, un module inconnu enfermait sur une liste vide, un statut
 * inconnu laissait la liste sans onglet actif.
 */
export function lireFiltres(sp: {
  status?: string | string[] | undefined;
  module?: string | string[] | undefined;
}): { status: "published" | "draft" | undefined; module: string | undefined } {
  return {
    status: sp.status === "published" || sp.status === "draft" ? sp.status : undefined,
    module:
      typeof sp.module === "string" && (isValidModule(sp.module) || sp.module === MODULE_PORTRAITS)
        ? sp.module
        : undefined,
  };
}

export interface TranchePage {
  page: number;
  totalPages: number;
  skip: number;
  /** Rang de la première et de la dernière image affichées (0 si aucune). */
  debut: number;
  fin: number;
}

/** Au-delà de la fin : dernière page. */
export function trancheDePage(demandee: number, total: number): TranchePage {
  const totalPages = Math.max(1, Math.ceil(total / IMAGES_PAR_PAGE));
  const page = Math.min(Math.max(1, demandee), totalPages);
  const skip = (page - 1) * IMAGES_PAR_PAGE;
  return {
    page,
    totalPages,
    skip,
    debut: total === 0 ? 0 : skip + 1,
    fin: Math.min(skip + IMAGES_PAR_PAGE, total),
  };
}
