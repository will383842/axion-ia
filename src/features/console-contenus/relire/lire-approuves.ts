// Articles approuvés qui ne sont pas encore en ligne : LECTURE seule. La définition est celle du
// suivi des publications (`WHERE_APPROUVE_A_PUBLIER`). Lecture en panne : « indisponible ».

import "server-only";
import { prisma } from "@/lib/prisma";
import { getKillSwitch } from "@/server/actions/content-gen/kill-switch";
import { extractJobTitle } from "@/server/content-gen/shared/admin-labels";
import { WHERE_APPROUVE_A_PUBLIER } from "@/server/content-gen/shared/filtres-suivi-publications";

export const MAX_APPROUVES = 50;
const JOUR_MS = 86_400_000;
/** Au-delà, la publication ne reprend plus une actualité (même limite que le suivi). */
const AGE_MAX_ACTUALITE_JOURS = 7;

export interface LigneApprouvee {
  readonly jobId: string;
  readonly titre: string;
  readonly approuveLe: Date | null;
  readonly raison: string;
}

export type Approuves =
  | { readonly indisponible: true }
  | {
      readonly indisponible: false;
      readonly lignes: ReadonlyArray<LigneApprouvee>;
      readonly total: number;
    };

export function raisonAttente(e: {
  readonly pause: boolean;
  readonly contentType: string;
  readonly ecritLe: Date;
  readonly approuveLe: Date | null;
  readonly maintenant: Date;
}): string {
  const age = (d: Date) => (e.maintenant.getTime() - d.getTime()) / JOUR_MS;
  if (e.pause) return "La publication est en pause (Réglages).";
  if (e.contentType === "blog_from_rss" && age(e.ecritLe) > AGE_MAX_ACTUALITE_JOURS) {
    return "Actualité de plus de 7 jours : elle ne partira pas seule.";
  }
  if (e.approuveLe && age(e.approuveLe) > 2) {
    return "Approuvé depuis plus de deux jours sans être publié : à faire vérifier par un administrateur.";
  }
  return "En attente de son tour : limite du jour ou horaires de publication.";
}

export async function lireApprouves(
  maintenant: Date,
  /** Anciens articles jamais publiés : montrés dans leur propre partie, pas ici. */
  exclure: ReadonlyArray<string> = [],
): Promise<Approuves> {
  const where =
    exclure.length > 0
      ? { ...WHERE_APPROUVE_A_PUBLIER, jobId: { notIn: [...exclure] } }
      : WHERE_APPROUVE_A_PUBLIER;
  try {
    const [fiches, total, pause] = await Promise.all([
      prisma.reviewQueue.findMany({
        where,
        orderBy: { reviewedAt: "desc" },
        take: MAX_APPROUVES,
        select: {
          reviewedAt: true,
          job: { select: { id: true, contentType: true, createdAt: true, outputJsonRaw: true } },
        },
      }),
      prisma.reviewQueue.count({ where }),
      // Pause illisible : on ne l'annonce pas, la liste reste.
      getKillSwitch()
        .then((p) => p.active)
        .catch(() => false),
    ]);
    return {
      indisponible: false,
      total,
      lignes: fiches.map((f) => ({
        jobId: f.job.id,
        titre: extractJobTitle(f.job.outputJsonRaw) ?? "Sans titre",
        approuveLe: f.reviewedAt,
        raison: raisonAttente({
          pause,
          contentType: f.job.contentType,
          ecritLe: f.job.createdAt,
          approuveLe: f.reviewedAt,
          maintenant,
        }),
      })),
    };
  } catch (erreur) {
    console.error("[relire] approuvés indisponibles", erreur);
    return { indisponible: true };
  }
}
