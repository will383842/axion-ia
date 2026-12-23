// Le bloc « Après l'échange » de la fiche d'un candidat apporteur (2026-12-08) : ce qui est parti
// (e-mail, rappels J+3 / J+5), si le candidat a demandé son contrat, et le geste d'envoi.
//
// Composant SERVEUR : il lit le journal des envois (`email_logs`) des lignes de la personne et
// `details.contratDemande`. Le geste (`BoutonApresEchange`) n'est visible que pour l'administrateur
// qui peut engager l'organisme (`peutEngager(role, "contresigner")`, même niveau que le contrat) ;
// le serveur revérifie. Aucune donnée personnelle dans les journaux.

import { prisma } from "@/lib/prisma";
import { PREFIXE_JOB_RAPPEL_APRES_ECHANGE } from "@/lib/commercial-application/relance-apres-echange";
import { peutEngager } from "@/server/auth/habilitations";

import { BoutonApresEchange } from "./BoutonApresEchange";

const jourMois = (d: Date): string =>
  d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Paris" });

/** « 09/12 à 14 h 05 », heure de Paris. */
function jourEtHeure(d: Date): string {
  const h = d.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });
  const [hh = "", mm = ""] = h.split(":");
  return `${jourMois(d)} à ${hh} h ${mm}`;
}

export async function ApresEchangeApporteur({
  submissionId,
  contactEmailHash,
  details,
  nom,
  role,
}: {
  submissionId: string;
  contactEmailHash: string | null;
  details: Record<string, unknown> | null | undefined;
  nom: string;
  role: string | null | undefined;
}): Promise<React.ReactElement | null> {
  if (!peutEngager(role, "contresigner")) return null;

  let lignes: string[] = [submissionId];
  let journal: Array<{
    jobId: string | null;
    status: string;
    sentAt: Date | null;
    createdAt: Date;
  }> = [];
  try {
    if (contactEmailHash) {
      const autres = await prisma.submission.findMany({
        where: { contactEmailHash, deletedAt: null },
        select: { id: true },
        take: 20,
      });
      lignes = [...new Set([submissionId, ...autres.map((l) => l.id)])];
    }
    journal = await prisma.emailLog.findMany({
      where: {
        template: "apporteur-apres-echange",
        entityType: "Submission",
        entityId: { in: lignes },
        status: { in: ["pending", "sent"] },
      },
      orderBy: { createdAt: "asc" },
      select: { jobId: true, status: true, sentAt: true, createdAt: true },
    });
  } catch {
    // Lecture impossible : le bloc se contente du geste, le serveur refuse tout doublon.
  }

  const estRappel = (j: { jobId: string | null }): boolean =>
    (j.jobId ?? "").startsWith(PREFIXE_JOB_RAPPEL_APRES_ECHANGE);
  const premier = journal.find((j) => !estRappel(j));
  const rappel = (suffixe: "j3" | "j5") =>
    journal.find((j) => estRappel(j) && (j.jobId ?? "").endsWith(`-${suffixe}`));
  const r3 = rappel("j3");
  const r5 = rappel("j5");
  const demande = (details?.["contratDemande"] ?? null) as { le?: unknown } | null;
  const demandeLe =
    demande && typeof demande.le === "string" && !Number.isNaN(Date.parse(demande.le))
      ? new Date(demande.le)
      : null;

  const dit = (j: { status: string; sentAt: Date | null; createdAt: Date }): string =>
    j.status === "sent" && j.sentAt
      ? `envoyé le ${jourMois(j.sentAt)}`
      : `en attente d'envoi depuis le ${jourMois(j.createdAt)}`;

  return (
    <div className="mt-[var(--space-admin-3)] flex flex-col gap-[var(--space-admin-2)]">
      <h3 className="admin-h3">Après l&apos;échange</h3>
      <ul className="m-0 flex list-none flex-col gap-[var(--space-admin-1)] p-0 text-[length:var(--text-admin-sm)]">
        {premier ? (
          <li>E-mail {dit(premier)}</li>
        ) : (
          <li>Aucun e-mail envoyé après l&apos;échange.</li>
        )}
        {r3 ? <li>Rappel J+3 {dit(r3)}</li> : null}
        {r5 ? <li>Rappel J+5 {dit(r5)}</li> : null}
        {demandeLe ? (
          <li className="font-semibold">Contrat demandé le {jourEtHeure(demandeLe)}</li>
        ) : null}
      </ul>
      <div>
        <BoutonApresEchange submissionId={submissionId} nom={nom} />
      </div>
    </div>
  );
}
