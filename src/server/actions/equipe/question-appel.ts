"use server";

/**
 * Le super administrateur pose une question à l'apporteur sur un appel noté (A10a). La logique est dans
 * `src/server/equipe/demandes/question-appel.ts`. Deux interrupteurs relus à chaque geste, éteints par défaut :
 * `equipe.console_appels` et `equipe.e_mails_demande_appel`.
 */
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import {
  emailsSuiviAllumes,
  emettreQuestionDeclaration,
  jobIdQuestionDeclaration,
} from "@/server/equipe/demandes/emetteurs-appel";
import type { DbExamen } from "@/server/equipe/demandes/examen-appel";
import {
  poserQuestion,
  type DepsQuestion,
  type ResultatQuestion,
} from "@/server/equipe/demandes/question-appel";
import { jobIdDejaGare } from "@/server/email/outbox-service";

function deps(): DepsQuestion {
  return {
    interrupteur: () => interrupteurEquipeActif(CLES_EQUIPE.consoleAppels),
    emailsAllumes: emailsSuiviAllumes,
    session: async () => {
      const session = await auth();
      const id = session?.user?.id;
      if (!id) return null;
      return { userId: id, role: (session.user as { role?: string }).role ?? "" };
    },
    db: prisma as unknown as DbExamen,
    maintenant: () => new Date(),
    dejaPartie: async (ligneId) => {
      const jobId = jobIdQuestionDeclaration(ligneId);
      // Importé à l'appel : ce module tire la facturation, que la fiche d'une demande ne charge pas au démarrage.
      const { dejaEnvoye } = await import("@/features/apporteurs-reseau/commissions");
      return (await dejaEnvoye(jobId)) || jobIdDejaGare(jobId);
    },
    emettre: emettreQuestionDeclaration,
    noterIssue: (id, details) =>
      prisma.teamMemberEvent.update({ where: { id }, data: { details } }),
  };
}

const texte = (fd: FormData, nom: string): string | null => {
  const v = fd.get(nom);
  return typeof v === "string" && v.trim() !== "" ? v : null;
};

export async function poserQuestionAppel(
  _etat: ResultatQuestion | null,
  fd: FormData,
): Promise<ResultatQuestion | null> {
  return poserQuestion(
    {
      demandeId: texte(fd, "demandeId") ?? "",
      ligneId: texte(fd, "ligneId") ?? "",
      derniereLigneId: texte(fd, "derniereLigneId"),
      question: texte(fd, "question"),
    },
    deps(),
  );
}
