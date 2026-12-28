/**
 * Espace client : le POINT D'APPEL UNIQUE du journal d'accès (ADR 0086). La table arrive avec M2 (lot
 * L6) : d'ici là, cette fonction n'écrit RIEN. Le lot L6 n'aura que ce corps à remplir.
 *
 * Le type interdit déjà ce que le journal ne doit jamais porter : ni jeton, ni adresse, ni nom, ni IP.
 */
import type { Prisma } from "../../../../prisma/generated/client";

export type ActionAcces =
  | "lien_demande"
  | "lien_envoye"
  | "connexion"
  | "membre_invite"
  | "membre_retire"
  | "role_change"
  | "adresse_changee"
  | "acces_coupes";

export interface EvenementAcces {
  readonly action: ActionAcces;
  readonly clientId: string;
  readonly membreId: string | null;
}

/** À appeler DANS la transaction de l'acte tracé quand il y en a une : sans trace, pas d'acte (L6). */
export async function tracerAcces(
  _tx: Prisma.TransactionClient,
  _evenement: EvenementAcces,
): Promise<void> {
  // Lot L6 : `espace_client_journal`.
}
