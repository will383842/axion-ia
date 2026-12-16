/**
 * Contrôle anti-doublon d'un sujet du plan (plan 365 + liste prioritaire 2027) — lectures Prisma.
 * Appelé trois fois, avec les MÊMES règles (`quality/garde-doublon-sujet`) :
 *  1. au choix du sujet (`tickPlan365`, via `articlesPublies` + `contenusEnFile`) ;
 *  2. juste avant la rédaction payante (`content-gen-worker`) ;
 *  3. juste avant la publication d'un nouvel article (`content-publish-worker`).
 * Aucune migration. Un doublon est ÉCARTÉ (job `cancelled`, motif `plan365_doublon_*`, jamais
 * repris) et ne bloque jamais le sujet suivant. Échec OUVERT sur panne de lecture : une base
 * illisible ne doit pas arrêter la production (le job est alors contrôlé à l'étape suivante).
 */

import { prisma } from "@/lib/prisma";
import { relectureExigeeParOrigine } from "../quality/relecture-obligatoire";
import { titleOfPayload } from "../quality/dedup-guard";
import {
  detecterDoublonSujet,
  type ContenuExistant,
  type DoublonDetecte,
} from "../quality/garde-doublon-sujet";

/** Statuts d'un job dont le contenu n'est pas (encore) publié : « en file ». */
export const STATUTS_EN_FILE = [
  "queued",
  "running",
  "needs_review",
  "approved",
  "publishing",
] as const;

const LIMITE_FILE = 5000;

export function estJobDuPlan(inputPayload: unknown): boolean {
  return relectureExigeeParOrigine(inputPayload);
}

export async function lireContenusEnFile(args: {
  /** Le job qui demande le contrôle : jamais comparé à lui-même. */
  readonly exclureJobId?: string;
  /**
   * Ne compare qu'aux jobs créés AVANT celui-ci : deux brouillons voisins ne s'écartent pas l'un
   * l'autre (le plus ancien garde sa place), et un sujet jamais encore créé n'en a pas.
   */
  readonly creesAvant?: Date;
}): Promise<ReadonlyArray<{ titre: string; slug: string }>> {
  const lignes = await prisma.contentGenJob.findMany({
    where: {
      status: { in: [...STATUTS_EN_FILE] },
      ...(args.exclureJobId ? { id: { not: args.exclureJobId } } : {}),
      ...(args.creesAvant ? { createdAt: { lt: args.creesAvant } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: LIMITE_FILE,
    select: { inputPayload: true },
  });
  return lignes.flatMap((l) => {
    const titre = titleOfPayload(l.inputPayload);
    return titre ? [{ titre, slug: "" }] : [];
  });
}

export async function lireArticlesPublies(): Promise<
  ReadonlyArray<{ titre: string; slug: string }>
> {
  const lignes = await prisma.articleTranslation.findMany({
    where: { locale: "fr", article: { status: "published" } },
    select: { title: true, slug: true },
  });
  return lignes.map((l) => ({ titre: l.title, slug: l.slug }));
}

/**
 * Premier doublon d'un titre contre tous les contenus publiés et en file, ou `null`.
 * `null` aussi quand la lecture échoue (échec ouvert, voir l'en-tête).
 */
export async function chercherDoublonSujet(args: {
  readonly titre: string;
  readonly motCle?: string;
  readonly jobId: string;
  readonly jobCreeLe: Date;
}): Promise<DoublonDetecte | null> {
  try {
    const [publies, enFile] = await Promise.all([
      lireArticlesPublies(),
      lireContenusEnFile({ exclureJobId: args.jobId, creesAvant: args.jobCreeLe }),
    ]);
    const corpus: ContenuExistant[] = [
      ...publies.map((p) => ({ ...p, source: "publie" as const })),
      ...enFile.map((p) => ({ ...p, source: "en_file" as const })),
    ];
    return detecterDoublonSujet(
      { titre: args.titre, ...(args.motCle ? { motCle: args.motCle } : {}) },
      corpus,
    );
  } catch {
    return null;
  }
}
