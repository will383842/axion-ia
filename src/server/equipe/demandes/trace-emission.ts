/**
 * Trace d'un e-mail d'appel qui n'a pas pu être mis en file (régime « appel_v4 »).
 *
 * Les émetteurs rendent un résultat typé (`ResultatEmission`). Ce fichier le range sur la même ligne de journal que le
 * rattrapage (`team_member_events`) : le geste, le gabarit et le résultat, jamais une adresse, un nom ni un texte libre.
 * `mis-en-file`, `retenu` (alerte de la retenue elle-même) et `deja` (déjà parti) ne laissent rien. Ne lève jamais.
 */
import { alerterUrgent } from "@/features/apporteurs-reseau/alerte-telegram";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import type { ResultatEmission } from "@/server/equipe/demandes/emetteurs-appel";

/** Colonne `action` : VARCHAR(40). */
export const ACTION_EMAIL_NON_PARTI = "demande.email_non_parti";

/** Ce que l'appelant a vu : un résultat de l'émetteur, ou « echec » quand l'émetteur a levé. */
export type IssueEmission = ResultatEmission | "echec";

const SANS_TRACE = new Set<IssueEmission>(["mis-en-file", "retenu", "deja"]);

export const traceDemandeEmission = (issue: IssueEmission): boolean => !SANS_TRACE.has(issue);

/** Phrase lisible pour la console (aucune donnée de la personne). */
export function phraseIssueEmission(issue: IssueEmission): string {
  return issue === "indisponible"
    ? "L'e-mail à l'apporteur n'est pas parti : adresse ou file indisponible."
    : issue === "ignore"
      ? "L'e-mail à l'apporteur n'est pas parti : règle ou interrupteur éteint."
      : "L'e-mail à l'apporteur n'est pas parti : une erreur est survenue.";
}

export async function tracerIssueEmission(e: {
  demandeId?: string | null;
  submissionId?: string | null;
  gabarit: string;
  issue: IssueEmission;
  /** Identifiant de la réponse du client, quand le gabarit en a un. */
  replyId?: string;
  /** Ligne du journal d'appel, pour la décision d'un examen : plusieurs par demande possibles. */
  appelId?: string;
}): Promise<void> {
  if (!traceDemandeEmission(e.issue)) return;
  try {
    const d = await prisma.teamMemberDemande.findFirst({
      where: e.demandeId ? { id: e.demandeId } : { submissionId: e.submissionId ?? "" },
      select: { id: true, memberId: true },
    });
    if (!d) return;
    const data = {
      action: ACTION_EMAIL_NON_PARTI,
      actor: "systeme",
      details: {
        demandeId: d.id,
        gabarit: e.gabarit,
        resultat: e.issue,
        ...(e.replyId ? { replyId: e.replyId } : {}),
        ...(e.appelId ? { appelId: e.appelId } : {}),
      },
    };
    try {
      await prisma.teamMemberEvent.create({ data: { memberId: d.memberId, ...data } });
    } catch (err) {
      // Fiche retirée depuis la demande (la demande n'a pas de clé étrangère vers elle, la trace si) : la trace est
      // gardée sans rattachement plutôt que perdue.
      if ((err as { code?: unknown } | null)?.code !== "P2003") throw err;
      await prisma.teamMemberEvent.create({ data: { memberId: null, ...data } });
    }
    // « ignore » est parfois normal (règle de l'état) : seule l'écriture ci-dessus le dit. Une panne alerte l'équipe.
    if (e.issue !== "ignore") {
      await alerterUrgent({
        cle: `appel-email-non-parti-${d.id}-${e.gabarit}${e.replyId ? `-${e.replyId}` : ""}${e.appelId ? `-${e.appelId}` : ""}`,
        texte: `⚠️ Un e-mail à l'apporteur (${e.gabarit}) n'est pas parti. Fiche : ${SITE_URL}${adminPath("fr", `collaborateurs/demandes/${d.id}`)}`,
        etape: "appel-email-non-parti",
        groupe: "clients",
        silencieux: true,
      });
    }
  } catch {
    // Ne change jamais le résultat du geste.
  }
}
