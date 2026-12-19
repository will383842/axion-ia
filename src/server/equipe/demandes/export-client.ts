/**
 * RGPD C3 (art. 15) : ce que le régime « garde » écrit sur le CLIENT dans `team_member_demandes`.
 *
 * Neuf champs : l'heure de l'appel déclaré, son issue, le second essai (date, issue), l'heure promise au client, l'e-mail témoin, le créneau choisi et
 * « rien reçu ». Jamais `verification*`, `derogation*` ni l'identifiant de l'apporteur : ce sont des notes internes
 * ou des données sur un tiers (art. 15.4). Lecture seule, aucune écriture.
 */
import { estTableAbsente } from "@/lib/commercial-application/reponse-entrante";
import { prisma } from "@/lib/prisma";

export interface DemandeGardeExportee {
  readonly submissionId: string;
  readonly rappelPersonneAt: Date | null;
  readonly rappelPersonneIssue: string | null;
  readonly secondEssaiAt: Date | null;
  readonly secondEssaiIssue: string | null;
  readonly promesseClientAt: Date | null;
  readonly clientTemoinEnvoyeAt: Date | null;
  readonly clientCreneau: string | null;
  readonly clientCreneauAt: Date | null;
  readonly clientRienRecuAt: Date | null;
}

export async function exporterDemandesGardePour(
  submissionIds: readonly string[],
): Promise<DemandeGardeExportee[]> {
  if (submissionIds.length === 0) return [];
  try {
    const lignes = await prisma.teamMemberDemande.findMany({
      where: { submissionId: { in: [...submissionIds] } },
      select: {
        submissionId: true,
        rappelPersonneAt: true,
        rappelPersonneIssue: true,
        secondEssaiAt: true,
        secondEssaiIssue: true,
        promesseClientAt: true,
        clientTemoinEnvoyeAt: true,
        clientCreneau: true,
        clientCreneauAt: true,
        clientRienRecuAt: true,
      },
    });
    // Une demande sans aucune trace du régime n'apprend rien à la personne : elle ne sort pas.
    return lignes.filter(
      (l) =>
        l.rappelPersonneAt ||
        l.rappelPersonneIssue ||
        l.secondEssaiAt ||
        l.secondEssaiIssue ||
        l.promesseClientAt ||
        l.clientTemoinEnvoyeAt ||
        l.clientCreneau ||
        l.clientCreneauAt ||
        l.clientRienRecuAt,
    );
  } catch (e) {
    if (estTableAbsente(e)) return []; // table pas encore migrée (fenêtre app/worker)
    throw e;
  }
}
