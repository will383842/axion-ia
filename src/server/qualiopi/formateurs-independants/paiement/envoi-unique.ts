/**
 * Lot L8-5 — UN e-mail d'indemnité, jamais deux fois. La recherche d'une trace
 * (corbeille, journal), la relecture du marqueur de la mission et l'envoi se font
 * sous le verrou du formateur, le même que les décisions d'indemnité.
 *
 * Module neutre : le moteur des missions l'appelle, il ne l'importe donc pas.
 */

import { prisma } from "@/lib/prisma";
import {
  DELAIS_TRANSACTION_SOUS_VERROU_REMUNERATION,
  prendreVerrousRemuneration,
} from "@/server/qualiopi/remuneration/verrou-remuneration";

import { envoyer, type EnvoiFormateur, type ResultatEnvoiFormateur } from "../envois";

export type EnvoiUneFois =
  | ResultatEnvoiFormateur
  | "deja_parti"
  /** Une décision a été prise entre-temps : cet e-mail n'a plus lieu d'être. */
  | "sans_objet";

/**
 * `parti` : garé (quel que soit son sort) ou enfilé. `annulee` : la dernière
 * trace dit que l'envoi a été retenu au départ. `libre` : rien, ou un échec.
 */
export type TraceEnvoi = "parti" | "annulee" | "libre";

type Lecteur = Pick<typeof prisma, "emailOutbox" | "emailLog">;

export async function traceEnvoi(db: Lecteur, jobId: string): Promise<TraceEnvoi> {
  const gare = await db.emailOutbox.findFirst({ where: { jobId }, select: { id: true } });
  if (gare !== null) return "parti";
  const traces = await db.emailLog.findMany({
    where: { jobId },
    orderBy: { createdAt: "desc" },
    select: { status: true },
  });
  if (traces.some((t) => t.status !== "failed" && t.status !== "cancelled")) return "parti";
  return traces[0]?.status === "cancelled" ? "annulee" : "libre";
}

export async function envoyerUneSeuleFois(
  trainerId: string,
  e: EnvoiFormateur & { jobId: string },
  attendu: { readonly missionId: string; readonly motifs: ReadonlyArray<string> },
): Promise<EnvoiUneFois> {
  return prisma.$transaction(async (tx) => {
    await prendreVerrousRemuneration(tx, { periodes: [], trainerIds: [trainerId] });
    const relue = await tx.missionFormateur.findUnique({
      where: { id: attendu.missionId },
      select: { lettreBlocageMotif: true },
    });
    if (!attendu.motifs.includes(relue?.lettreBlocageMotif ?? "")) return "sans_objet";
    if ((await traceEnvoi(tx, e.jobId)) === "parti") return "deja_parti";
    return envoyer(e);
  }, DELAIS_TRANSACTION_SOUS_VERROU_REMUNERATION);
}
