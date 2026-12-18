/**
 * Une demande de TEST (adresse de la maison, mot « test » ou « essai ») ne doit ni déclencher l'alerte Telegram de
 * l'offre de priorité ni gonfler les compteurs de la console. On la REPÈRE (`ficheDeTestProbable`), on ne supprime
 * rien et on ne la cache pas des listes. Lecture impossible : « pas un test » (une vraie demande n'est jamais tue).
 */
import { ficheDeTestProbable } from "@/lib/commercial-application/fiche-de-test-probable";
import type { prisma } from "@/lib/prisma";

type DbSubmission = Pick<typeof prisma, "submission">;

export function estSoumissionDeTest(s: {
  contactName?: string | null;
  contactEmail?: string | null;
}): boolean {
  return ficheDeTestProbable({ nom: s.contactName ?? null, email: s.contactEmail ?? null });
}

/** Identifiants des soumissions qui ressemblent à un essai, parmi `submissionIds`. */
export async function soumissionsDeTest(
  db: DbSubmission,
  submissionIds: readonly string[],
): Promise<Set<string>> {
  const ids = [...new Set(submissionIds.filter(Boolean))];
  if (ids.length === 0) return new Set();
  try {
    const subs = await db.submission.findMany({
      where: { id: { in: ids } },
      select: { id: true, contactName: true, contactEmail: true },
    });
    return new Set(subs.filter(estSoumissionDeTest).map((s) => s.id));
  } catch {
    return new Set();
  }
}
