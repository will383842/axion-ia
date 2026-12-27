/**
 * Qualiopi — VERROU CONSULTATIF de facturation d'une session.
 *
 * Toute écriture qui décide « cette session a-t-elle déjà sa facture ? » puis
 * agit en conséquence passe par ici : l'émission (bouton « Générer la facture de
 * formation » ET automate du lendemain) et la reprise d'une facture automatique
 * restée sans PDF ni e-mail. Lire puis écrire se traverse à deux ; le verrou
 * sérialise sans migration.
 *
 * `pg_try_advisory_xact_lock` et non la variante bloquante : celui qui trouve la
 * session tenue ne doit pas attendre pour constater ensuite qu'elle est
 * facturée — il le DIT (bouton) ou s'abstient (cron).
 *
 * ⚠️ Le verrou est tenu par la connexion de la transaction ; le travail passé en
 * rappel utilise le client global. C'est voulu (une émission ne peut pas vivre
 * dans une transaction interactive : sa reprise sur P2002 aborterait la
 * transaction), et c'est correct pour un verrou consultatif. Coût : une
 * connexion du pool occupée pendant l'émission.
 *
 * ⚠️ Si le rappel dépasse le délai de la transaction, celle-ci lève alors que
 * l'écriture a pu aboutir. L'appelant ne doit donc JAMAIS conclure « rien n'a
 * été écrit » d'une exception : les factures incomplètes sont retrouvées par
 * l'état de la base (`facturesSessionIncompletes`), pas par un journal.
 */

import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../../prisma/generated/client";

export function cleVerrouFactureSession(sessionId: string): string {
  return `facture_session:${sessionId}`;
}

/**
 * Le MÊME verrou, en mode PARTAGÉ, jusqu'à la fin de `tx` : pour une écriture qui exige seulement
 * qu'aucune facture GLOBALE ne soit en cours d'émission (facture d'une place, passage en inter).
 * Deux places d'une même session se facturent donc en même temps ; une émission globale, elle,
 * exclut les deux et réciproquement. `false` = une émission est en cours.
 *
 * Ce n'est pas le verrou de ligne de la session : l'émission globale ne tourne pas toujours dans une
 * transaction, et l'y mettre changerait le sort d'un rattachement de créance en échec. Jamais
 * bloquant, donc jamais d'interblocage avec les verrous de ligne.
 */
export async function retenirFacturationSession(
  tx: Prisma.TransactionClient,
  sessionId: string,
): Promise<boolean> {
  const cle = cleVerrouFactureSession(sessionId);
  const lignes = await tx.$queryRaw<Array<{ acquis: boolean }>>`
    SELECT pg_try_advisory_xact_lock_shared(hashtext(${cle})) AS acquis`;
  return lignes[0]?.acquis === true;
}

/**
 * Le verrou EXCLUSIF, celui d'une émission globale, jusqu'à la fin de `tx`. `false` = une émission
 * (globale ou d'une place) est en cours. Jamais bloquant non plus.
 */
export async function reserverFacturationSession(
  tx: Prisma.TransactionClient,
  sessionId: string,
): Promise<boolean> {
  const cle = cleVerrouFactureSession(sessionId);
  const lignes = await tx.$queryRaw<Array<{ acquis: boolean }>>`
    SELECT pg_try_advisory_xact_lock(hashtext(${cle})) AS acquis`;
  return lignes[0]?.acquis === true;
}

/**
 * Le verrou EXCLUSIF, en ATTENDANT son tour (10 s au plus, puis erreur), jusqu'à la fin de `tx`. Pour
 * une écriture qui n'a personne à qui dire « réessayez » : le recalcul des parts d'un dossier. À
 * appeler en PREMIER dans une transaction neuve : elle ne tient alors rien que l'émission en cours
 * puisse attendre, donc aucun interblocage.
 */
export async function attendreFacturationSession(
  tx: Prisma.TransactionClient,
  sessionId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT set_config('lock_timeout', '10s', true)`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cleVerrouFactureSession(sessionId)}))`;
}

export type IssueVerrou<T> = { acquis: true; valeur: T } | { acquis: false };

export async function avecVerrouFactureSession<T>(
  sessionId: string,
  travail: () => Promise<T>,
): Promise<IssueVerrou<T>> {
  return prisma.$transaction(
    async (tx) => {
      if (!(await reserverFacturationSession(tx, sessionId))) return { acquis: false } as const;
      return { acquis: true, valeur: await travail() } as const;
    },
    { maxWait: 10_000, timeout: 60_000 },
  );
}
