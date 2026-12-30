/**
 * E-mail d'accès à l'espace client dont la tâche est morte par BLOCAGE (ADR 0086, lot L4).
 *
 * Un worker tué deux fois en pleine tâche : BullMQ marque la tâche (`moveStalledJobsToWait`), puis la fait
 * échouer SANS rappeler le processeur (`Worker.processJob`, bullmq 5.81). Seul l'événement `failed`
 * arrive, et la ligne du journal resterait « en attente ». La tâche, elle, n'est plus dans Redis
 * (`removeOnFail`) : le journal est la seule trace.
 *
 * Le motif est FIXE : ni adresse, ni lien. Ne lève jamais.
 */
import { NOMS_ESPACE_CLIENT } from "@/lib/email/templates/espace-client-noms";
import { prisma } from "@/lib/prisma";

export const MOTIF_TACHE_BLOQUEE =
  "Envoi interrompu deux fois par un arrêt du worker : l'e-mail n'est peut-être pas parti. La personne peut redemander un lien.";

/** Gabarit d'accès à l'espace client : sa tâche bloquée se clôt ici, pas par la trace d'envoi. */
export const estGabaritDAccesEspace = (gabarit: string): boolean =>
  NOMS_ESPACE_CLIENT.includes(gabarit);

export async function cloreTacheEspaceClientBloquee(tache: {
  readonly id: string | undefined;
  readonly gabarit: string;
}): Promise<void> {
  if (tache.id === undefined || !NOMS_ESPACE_CLIENT.includes(tache.gabarit)) return;
  try {
    // Seulement une ligne « en attente » : un « envoyé » ne se réécrit pas.
    await prisma.emailLog.updateMany({
      where: { jobId: tache.id, status: "pending" },
      data: { status: "failed", error: MOTIF_TACHE_BLOQUEE, failedAt: new Date() },
    });
  } catch (e) {
    const nom = e instanceof Error ? e.name : "erreur";
    console.error(`[email-log] tâche bloquée non close (${tache.id}) : ${nom}`);
  }
}
