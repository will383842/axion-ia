/**
 * Console « Chaîne » du job (lot L7) : lectures SEULES. Chaque source échoue isolément en
 * « indisponible » (table absente P2021, panne, URL stub de build), jamais en 0. Aucune écriture.
 */

import { prisma } from "@/lib/prisma";
import {
  construireContenusEnCours,
  construirePanneauChaine,
  evaluerAlarmePorte,
  type AlarmePorte,
  type CoutRoleJob,
  type LigneEnCours,
  type PanneauChaine,
  type RefusJob,
} from "./vue-job";
import type { Source } from "./vue-console";

const MAX_LIGNES = 2000;
const JOUR_MS = 86_400_000;

async function lire<T>(f: () => Promise<T>): Promise<Source<T>> {
  try {
    return { etat: "ok", valeur: await f() };
  } catch (e) {
    if ((e as Error | null)?.message === "tronque") {
      return {
        etat: "indisponible",
        raison: `Plus de ${MAX_LIGNES} lignes : liste tronquée, affinage nécessaire.`,
      };
    }
    const absente = (e as { code?: string } | null)?.code === "P2021";
    return {
      etat: "indisponible",
      raison: absente ? "La table n'existe pas encore." : "Lecture impossible.",
    };
  }
}

const estStub = (): boolean => process.env.DATABASE_URL?.includes("stub.invalid") === true;
const INDISPO_STUB = { etat: "indisponible", raison: "Base indisponible." } as const;

export interface PanneauJob {
  /** Faux pour un job qui n'est pas du plan 365 : le panneau n'apparaît pas du tout. */
  readonly concerne: boolean;
  readonly panneau: Source<PanneauChaine>;
}

export async function lirePanneauJob(jobId: string): Promise<PanneauJob> {
  if (estStub()) return { concerne: false, panneau: INDISPO_STUB };
  const job = await lire(() =>
    prisma.contentGenJob.findUnique({
      where: { id: jobId },
      select: { idempotencyKey: true, createdBy: true, outputJsonRaw: true },
    }),
  );
  // Lecture du job impossible : on ne sait pas s'il est du plan 365, donc rien n'est affiché.
  if (job.etat === "indisponible" || job.valeur === null) {
    return { concerne: false, panneau: INDISPO_STUB };
  }
  // Un job hors plan 365 n'a pas de panneau : aucune autre lecture ne part.
  const concerne = job.valeur.idempotencyKey?.startsWith("plan365:v1:") === true;
  if (!concerne) return { concerne: false, panneau: INDISPO_STUB };
  const refus = await lire<ReadonlyArray<RefusJob>>(async () =>
    (
      await prisma.contenuRefus.findMany({
        where: { jobId },
        orderBy: { createdAt: "asc" },
        take: MAX_LIGNES,
        select: {
          role: true,
          code: true,
          critere: true,
          sectionEnCause: true,
          preuve: true,
          tentative: true,
          versionPorte: true,
          createdAt: true,
        },
      })
    ).map((r) => ({
      role: r.role,
      code: r.code,
      critere: r.critere,
      section: r.sectionEnCause,
      preuve: r.preuve,
      tentative: r.tentative,
      versionPorte: r.versionPorte,
      createdAt: r.createdAt,
    })),
  );
  const couts = await lire<ReadonlyArray<CoutRoleJob>>(async () => {
    const lignes = await prisma.costLedger.groupBy({
      by: ["role"],
      where: { jobId, role: { not: null } },
      _sum: { costUsd: true },
    });
    return lignes.map((l) => ({ role: l.role ?? "(sans rôle)", usd: Number(l._sum.costUsd ?? 0) }));
  });
  return {
    concerne,
    panneau: construirePanneauChaine(job.valeur.outputJsonRaw, refus, couts, {
      createdBy: job.valeur.createdBy,
    }),
  };
}

export interface SuiviChaine {
  readonly enCours: Source<ReadonlyArray<LigneEnCours>>;
  readonly alarme: AlarmePorte;
}

export async function lireSuiviChaine(periodeJours = 30): Promise<SuiviChaine> {
  if (estStub()) {
    return {
      enCours: INDISPO_STUB,
      alarme: { niveau: "indisponible", raison: INDISPO_STUB.raison },
    };
  }
  const maintenant = new Date();
  const depuis = new Date(maintenant.getTime() - periodeJours * JOUR_MS);

  const enCours = await lire(async () => {
    const jobs = await prisma.contentGenJob.findMany({
      where: {
        idempotencyKey: { startsWith: "plan365:v1:" },
        status: { in: ["running_qa", "running", "queued"] },
      },
      select: {
        id: true,
        status: true,
        createdAt: true,
        createdBy: true,
        inputPayload: true,
        outputJsonRaw: true,
      },
      orderBy: { createdAt: "asc" },
      take: MAX_LIGNES + 1,
    });
    // Une lecture bornée qui atteint la borne n'est plus la liste complète : « indisponible ».
    if (jobs.length > MAX_LIGNES) throw new Error("tronque");
    return construireContenusEnCours(
      jobs.map((j) => {
        const p = j.inputPayload as { title?: unknown } | null;
        const o = j.outputJsonRaw as { chaine?: { issue?: unknown } } | null;
        return {
          id: j.id,
          status: j.status,
          createdAt: j.createdAt,
          createdBy: j.createdBy,
          titre: typeof p?.title === "string" ? p.title : null,
          issue: typeof o?.chaine?.issue === "string" ? o.chaine.issue : null,
        };
      }),
      maintenant,
    );
  });

  // Contenus DISTINCTS : un contenu refusé puis passé après réécriture ne compte qu'une fois.
  const portes = await lire(async () => {
    const refuses = await prisma.contenuRefus.findMany({
      where: { role: "porte", createdAt: { gte: depuis }, jobId: { not: null } },
      distinct: ["jobId"],
      select: { jobId: true },
      take: MAX_LIGNES + 1,
    });
    const passes = await prisma.contentGenJob.findMany({
      where: {
        idempotencyKey: { startsWith: "plan365:v1:" },
        createdAt: { gte: depuis },
        outputJsonRaw: { path: ["chaine", "issue"], equals: "a_relire" },
      },
      select: { id: true },
      take: MAX_LIGNES + 1,
    });
    // Une lecture bornée qui atteint la borne n'est plus un compte exact.
    if (refuses.length > MAX_LIGNES || passes.length > MAX_LIGNES) throw new Error("tronque");
    const ids = new Set(refuses.map((r) => r.jobId));
    for (const p of passes) ids.add(p.id);
    return { arrives: ids.size, refuses: refuses.length };
  });
  const arrivesALaPorte: Source<number> =
    portes.etat === "ok" ? { etat: "ok", valeur: portes.valeur.arrives } : portes;
  const refusesParLaPorte: Source<number> =
    portes.etat === "ok" ? { etat: "ok", valeur: portes.valeur.refuses } : portes;
  return { enCours, alarme: evaluerAlarmePorte({ arrivesALaPorte, refusesParLaPorte }) };
}
