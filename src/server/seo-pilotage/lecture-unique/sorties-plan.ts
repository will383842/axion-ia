/**
 * Lecteur de la liste « Sorties du plan » (P-technique-2) : la valeur JSON `seo_registre_urls_disparues`
 * de `ContentGenConfig`, écrite chaque jour par l'inventaire. Lecture seule, aucun appel externe, adresses
 * du site seulement (aucun chiffre de trafic). `null` = illisible ou jamais écrite : jamais un zéro.
 * La garde de rôle est celle de l'écran Pilotage SEO (la page refuse avant de charger quoi que ce soit).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  CLE_REGISTRE_DISPARUES,
  lireRegistre,
  type CauseSortie,
} from "../inventaire/registre-disparues";

export interface LigneSortiePlan {
  readonly adresse: string;
  readonly sortieLe: string;
  readonly vuLe: string | null;
  readonly cause: CauseSortie;
}

export interface VueSortiesPlan {
  readonly total: number;
  readonly dernierJour: string | null;
  readonly sortiesDuJour: number;
  /** Les plus récentes d'abord, bornées à `LIGNES_MAX`. */
  readonly lignes: ReadonlyArray<LigneSortiePlan>;
  readonly tronquee: boolean;
}

export const LIGNES_MAX = 200;

export type LecteurSortiesPlan = {
  readonly contentGenConfig: Pick<PrismaClient["contentGenConfig"], "findUnique">;
};

export async function lireSortiesPlan(prisma: LecteurSortiesPlan): Promise<VueSortiesPlan | null> {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({
      where: { key: CLE_REGISTRE_DISPARUES },
    });
    if (!ligne) return null;
    const r = lireRegistre(ligne.value);
    if (!r.dernierJour && !r.dernierPassage) return null;
    const toutes = Object.entries(r.disparues)
      .map(([adresse, e]) => ({
        adresse,
        sortieLe: String(e.le),
        vuLe: typeof e.vuLe === "string" ? e.vuLe : null,
        cause: e.cause ?? ("inconnue" as const),
      }))
      .sort((a, b) => b.sortieLe.localeCompare(a.sortieLe) || a.adresse.localeCompare(b.adresse));
    return {
      total: toutes.length,
      dernierJour: r.dernierJour || null,
      sortiesDuJour: toutes.filter((l) => l.sortieLe === r.dernierJour).length,
      lignes: toutes.slice(0, LIGNES_MAX),
      tronquee: toutes.length > LIGNES_MAX,
    };
  } catch {
    return null;
  }
}
