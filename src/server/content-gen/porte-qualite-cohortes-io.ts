/**
 * Porte qualité : accès base des cohortes (Q12).
 * - lecture pour l'onglet 3 de la console (§ 12.2) ;
 * - exécution de l'instantané hebdomadaire, appelée par `content-cohortes-worker.ts`.
 * Séparé de `porte-qualite-io.ts` : cette lecture ne touche que `porte_cohortes` (et, pour la
 * tâche, les tables déjà collectées par le pilotage). Table absente : « indisponible », jamais 0.
 */

import { prisma } from "@/lib/prisma";
import type { PrismaClient } from "../../../prisma/generated/client";
import {
  construireVueCohortes,
  type LigneCohorteLue,
  type Source,
  type VueCohortes,
} from "@/server/content-gen/porte-qualite";
import {
  tacheInstantaneCohortes,
  type AccesCohortes,
  type BilanCohortes,
} from "@/server/content-gen/porte-qualite/cohortes-tache";

const MAX_COHORTES = 26;

/** Onglet 3 : relit les instantanés, sans recalcul. */
export async function lireVueCohortes(): Promise<VueCohortes> {
  let lignes: Source<ReadonlyArray<LigneCohorteLue>>;
  try {
    const rows = await prisma.porteCohorte.findMany({
      orderBy: { semaine: "desc" },
      take: MAX_COHORTES,
    });
    lignes = { etat: "ok", valeur: rows };
  } catch (e) {
    const absente = (e as { code?: string } | null)?.code === "P2021";
    lignes = {
      etat: "indisponible",
      raison: absente
        ? "La table des cohortes n'existe pas encore."
        : "Lecture des cohortes impossible.",
    };
  }
  return construireVueCohortes(lignes);
}

/** Adapte le client de base au contrat sans E/S de la tâche. */
export function accesCohortesDepuisPrisma(p: PrismaClient): AccesCohortes {
  return {
    routes: ({ debut, finExclue }) =>
      p.siteRoute.findMany({
        where: {
          visibility: "public",
          status: "live",
          removedAt: null,
          pathRendered: { startsWith: "/fr/blog/" },
          // L5 : une page noindex (isIndexable = false) ne sera jamais indexée par construction ;
          // elle n'entre pas dans le dénominateur du taux d'indexation (sinon le coupe-circuit
          // se déclenche sur des pages qui ne devaient pas l'être). `null` (inconnu) reste compté.
          NOT: [{ pathRendered: { contains: "[" } }, { isIndexable: false }],
          createdAt: { gte: debut, lt: finExclue },
        },
        select: { pathRendered: true, createdAt: true },
      }),
    inspections: (chemins, limite) =>
      p.gscInspection.findMany({
        where: { chemin: { in: [...chemins] }, inspecteLe: { lt: limite } },
        select: { chemin: true, inspecteLe: true, verdict: true },
      }),
    joursGsc: (chemins, debut, finExclue) =>
      p.gscPageJour.findMany({
        where: {
          chemin: { in: [...chemins] },
          typeRecherche: "web",
          date: { gte: debut, lt: finExclue },
        },
        select: { chemin: true, date: true, impressions: true },
      }),
    joursCollectes: (debut, finExclue) =>
      p.gscImportRun.count({
        where: {
          typeRecherche: "web",
          jour: { gte: debut, lt: finExclue },
          statut: "reussi",
        },
      }),
    // Les verdicts Q10 portent le `jobId` ; l'article publié porte `generatedByJobId`. On passe
    // par le slug pour ne compter QUE les contenus de la cohorte (jamais un contenu refusé).
    verdicts: async (chemins) => {
      const slugs = chemins
        .filter((c) => c.startsWith("/fr/blog/"))
        .map((c) => c.slice("/fr/blog/".length));
      if (slugs.length === 0) return [];
      const traductions = await p.articleTranslation.findMany({
        where: { locale: "fr", slug: { in: slugs } },
        select: { article: { select: { generatedByJobId: true } } },
      });
      const jobIds = [
        ...new Set(
          traductions
            .map((t) => t.article.generatedByJobId)
            .filter((id): id is string => typeof id === "string" && id !== ""),
        ),
      ];
      if (jobIds.length === 0) return [];
      const lignes = await p.contentQualityVerdict.findMany({
        where: { jobId: { in: jobIds }, mode: "reel" },
        orderBy: { createdAt: "desc" },
        select: { jobId: true, note: true, decidePar: true },
      });
      // Une seule ligne par contenu : le verdict le plus récent (les tentatives antérieures
      // ne doivent pas compter double dans la note moyenne).
      const parJob = new Map<string, { note: number | null; decidePar: string | null }>();
      for (const ligne of lignes) {
        if (typeof ligne.jobId !== "string" || parJob.has(ligne.jobId)) continue;
        parJob.set(ligne.jobId, { note: ligne.note, decidePar: ligne.decidePar });
      }
      return [...parJob.values()];
    },
    ecrire: (i) =>
      p.porteCohorte.upsert({
        where: { semaine: i.semaine },
        create: {
          semaine: i.semaine,
          publies: i.publies,
          indexes7j: i.indexes7j,
          indexes14j: i.indexes14j,
          indexes28j: i.indexes28j,
          impressions: i.impressions,
          noteMoyenne: i.noteMoyenne,
          derogations: i.derogations,
          versionPorte: i.versionPorte,
        },
        update: {
          publies: i.publies,
          indexes7j: i.indexes7j,
          indexes14j: i.indexes14j,
          indexes28j: i.indexes28j,
          impressions: i.impressions,
          noteMoyenne: i.noteMoyenne,
          derogations: i.derogations,
          versionPorte: i.versionPorte,
        },
      }),
  };
}

/** Exécute l'instantané avec le client de production. Ne lève pas sur une table du pilotage absente. */
export async function executerInstantaneCohortes(): Promise<BilanCohortes> {
  return tacheInstantaneCohortes({
    acces: accesCohortesDepuisPrisma(prisma),
    maintenant: () => new Date(),
  });
}
