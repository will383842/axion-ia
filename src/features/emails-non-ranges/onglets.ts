/** Les quatre onglets de l'écran et la condition de chacun. Module PUR. */
import type { Prisma } from "../../../prisma/generated/client";

export const ONGLETS = {
  "a-traiter": "À traiter",
  traites: "Traités",
  ranges: "Rangés automatiquement",
  spam: "Spam à vérifier",
} as const;

export type Onglet = keyof typeof ONGLETS;

export function lireOnglet(brut: string | undefined): Onglet {
  return (Object.keys(ONGLETS) as Onglet[]).find((o) => o === brut) ?? "a-traiter";
}

const OUVERTE = { traiteLe: null, rangeLe: null, ecarteLe: null } as const;

/** L'onglet où arrive un message rouvert ou remis à traiter. */
export function ongletOuvert(dossier: string): Onglet {
  return dossier === "spam" ? "spam" : "a-traiter";
}

/** Une ligne mise à l'écart (`ecarteLe`) n'est dans aucun onglet. */
export function conditionOnglet(onglet: Onglet): Prisma.EmailNonRangeWhereInput {
  switch (onglet) {
    case "a-traiter":
      return { dossier: "reception", ...OUVERTE };
    case "spam":
      return { dossier: "spam", ...OUVERTE };
    case "traites":
      return { traiteLe: { not: null }, ecarteLe: null };
    case "ranges":
      return { rangeLe: { not: null }, traiteLe: null, ecarteLe: null };
  }
}

/**
 * Ce qui attend : le plus ancien en tête, sauf le Spam à vérifier, lu du plus récent. Ce qui est clos : le geste le plus récent en tête, pour
 * retrouver tout de suite un message à rouvrir.
 */
export function ordreOnglet(onglet: Onglet): Prisma.EmailNonRangeOrderByWithRelationInput[] {
  if (onglet === "traites") return [{ traiteLe: "desc" }, { id: "asc" }];
  if (onglet === "ranges") return [{ rangeLe: "desc" }, { recuLe: "desc" }, { id: "asc" }];
  return [{ recuLe: onglet === "spam" ? "desc" : "asc" }, { id: "asc" }];
}
