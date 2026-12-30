/**
 * À appeler en DERNIÈRE instruction d'une transaction interactive qui écrit
 * dans une table à contrôle différé.
 *
 * Prisma 5.22 rend un SUCCÈS à l'appelant quand le `COMMIT` est refusé par un
 * trigger ou une clé `DEFERRABLE INITIALLY DEFERRED` : l'écriture est annulée
 * sans message. `SET CONSTRAINTS ALL IMMEDIATE` fait jouer ces contrôles dans
 * la transaction, où le refus lève une erreur normale.
 */

export interface TransactionSql {
  readonly $executeRawUnsafe: (sql: string) => PromiseLike<number>;
}

export async function controlerAvantDeValider(tx: TransactionSql): Promise<void> {
  await tx.$executeRawUnsafe("SET CONSTRAINTS ALL IMMEDIATE");
}
