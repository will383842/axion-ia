// Lecture de la page « À relire » (lot L2 de F156) : la MÊME définition que la pastille du menu.
// Aucune erreur n'est avalée : une panne de base remonte à `error.tsx` de la console.

import "server-only";
import { prisma } from "@/lib/prisma";
import { filtreARelire } from "../compteurs-donnees";
import { ficheDepuisLigne, type FicheARelire } from "./donnees";

/** Garde-fou de lecture : la file n'a jamais approché ce volume (200 était l'ancien plafond). */
export const MAX_FICHES = 500;

export interface LectureARelire {
  readonly fiches: ReadonlyArray<FicheARelire>;
  /** Total réel (`count` avec `filtreARelire()`), indépendant du plafond de lecture. */
  readonly total: number;
}

export async function lireARelire(): Promise<LectureARelire> {
  const where = filtreARelire();
  const [lignes, total] = await Promise.all([
    prisma.contentGenJob.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: MAX_FICHES,
      select: {
        id: true,
        createdAt: true,
        contentType: true,
        anchorVilleSlug: true,
        qualityScore: true,
        outputJsonRaw: true,
        campaign: { select: { name: true } },
        reviewQueue: { select: { id: true, status: true } },
      },
    }),
    prisma.contentGenJob.count({ where }),
  ]);
  return { fiches: lignes.map(ficheDepuisLigne), total };
}
