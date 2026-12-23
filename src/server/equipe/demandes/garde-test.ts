/**
 * Une demande de TEST (adresse de la maison, mot « test » ou « essai ») est repérée (`ficheDeTestProbable`) pour ne pas
 * gonfler les compteurs de la console. Elle ne dispense JAMAIS de l'alerte de l'offre de priorité : ce repérage repose sur ce que saisit le client, pas sur une marque posée par l'équipe. On ne supprime
 * rien ; une liste peut la replier si son nombre reste affiché et qu'un geste la montre. Lecture impossible : « pas un test » (une vraie demande n'est jamais tue).
 */
import { ficheDeTestProbable } from "@/lib/commercial-application/fiche-de-test-probable";
import { decryptPii } from "@/lib/pii-crypto";
import type { prisma } from "@/lib/prisma";

type DbSubmission = Pick<typeof prisma, "submission">;

/** Déchiffre (`enc:v1:`/`enc:v2:`) ; un clair ancien est rendu tel quel ; illisible = `null` (donc « pas un test »). */
function clair(v: string | null | undefined): string | null {
  if (!v) return null;
  try {
    return decryptPii(v);
  } catch {
    return null;
  }
}

/** `contactName` et `contactEmail` sont stockés CHIFFRÉS : on les déchiffre AVANT de les regarder. */
export function estSoumissionDeTest(s: {
  contactName?: string | null;
  contactEmail?: string | null;
}): boolean {
  return ficheDeTestProbable({ nom: clair(s.contactName), email: clair(s.contactEmail) });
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
