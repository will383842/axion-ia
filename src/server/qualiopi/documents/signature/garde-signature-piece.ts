/**
 * Verrous de la signature : un refus, une révocation, une annulation ou un remplacement ne doit
 * jamais croiser une signature en cours d'inscription (REFONTE-429).
 *
 * ORDRE DES VERROUS, le même partout, sinon interblocage :
 *   1. la ligne `devis` ; 2. la ligne `documents_generes` ; 3. la ligne du jeton.
 *
 * ⚠️ Verrouiller puis relire sont TOUJOURS deux instructions distinctes : en READ COMMITTED, une
 * seule instruction lirait un instantané d'avant l'attente du verrou. Et une écriture filtrée sur
 * une AUTRE table (ex. « pas signé par le client ») ne réévalue pas ce filtre après avoir attendu
 * une ligne seulement verrouillée : le verrou doit donc être pris AVANT, par son instruction.
 *
 * Aucun envoi réseau (R2, e-mail) entre ces verrous et la fin de la transaction.
 */

import type { Prisma } from "../../../../../prisma/generated/client";

/** Verrou (1) : la ligne `devis`, par son identifiant. */
export async function verrouillerDevis(
  tx: Prisma.TransactionClient,
  devisId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id::text AS id FROM devis WHERE id = ${devisId}::uuid FOR NO KEY UPDATE`;
}

/** Verrou (2) : la ligne de la pièce. */
export async function verrouillerPiece(
  tx: Prisma.TransactionClient,
  documentGenereId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id::text AS id FROM documents_generes WHERE id = ${documentGenereId}::uuid FOR NO KEY UPDATE`;
}

/**
 * Verrou (2) sur PLUSIEURS pièces, identifiants triés : deux écritures qui visent les mêmes pièces
 * les prennent dans le même ordre. Avant toute annulation automatique filtrée sur les signatures.
 */
export async function verrouillerPieces(
  tx: Prisma.TransactionClient,
  documentGenereIds: readonly string[],
): Promise<void> {
  for (const id of [...new Set(documentGenereIds)].sort()) await verrouillerPiece(tx, id);
}

/** Verrou (3) : la ligne du jeton. La révocation (`updateMany`) attend ce verrou. */
export async function verrouillerJeton(
  tx: Prisma.TransactionClient,
  tokenId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id::text AS id FROM document_signature_tokens WHERE id = ${tokenId}::uuid FOR NO KEY UPDATE`;
}
