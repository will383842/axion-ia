/**
 * Fusion de fiches et espace client (ADR 0086, lot L2) : retirer les accès AVANT de déplacer les
 * personnes, dans la transaction de l'appelant.
 *
 * Sans cela, la clé `(contact_id, client_id)` en ON UPDATE CASCADE emmènerait un membre VIVANT dans
 * l'autre entreprise : le Responsable de l'une deviendrait Responsable de l'autre.
 *
 * Rien n'est effacé : un membre se date et se motive (`retireLe`, `retireMotif`), un lien et une
 * session se révoquent. Rien n'est jamais rendu : après « Défaire », on invite de nouveau.
 *
 * Toute table `espace_client_*` doit être traitée ici (garde :
 * `__tests__/la-fusion-coupe-les-acces-de-l-espace-client.spec.ts`).
 */

import type { Tx } from "./base";

/** Verrouille les deux fiches : une invitation ou une personne ajoutée en même temps attend la fin. */
async function verrouillerFiches(tx: Tx, a: string, b: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM clients WHERE id IN (${a}::uuid, ${b}::uuid) ORDER BY id FOR UPDATE`;
}

async function revoquerLiensEtSessions(
  tx: Tx,
  membres: readonly { readonly id: string }[],
  le: Date,
): Promise<void> {
  const aRevoquer = { membreId: { in: membres.map((m) => m.id) }, revokedAt: null };
  await tx.espaceClientLien.updateMany({ where: aRevoquer, data: { revokedAt: le } });
  await tx.espaceClientSession.updateMany({ where: aRevoquer, data: { revokedAt: le } });
}

/** Fusion : tous les membres de la fiche absorbée perdent leur accès. Aucun rôle n'est hérité. */
export async function couperAccesAvantFusion(
  tx: Tx,
  f: { readonly absorbeeId: string; readonly absorbanteId: string },
): Promise<void> {
  await verrouillerFiches(tx, f.absorbeeId, f.absorbanteId);
  const le = new Date();
  // Membres déjà retirés compris : aucun lien ni aucune session ne leur survit.
  const membres = await tx.espaceClientMembre.findMany({
    where: { clientId: f.absorbeeId },
    select: { id: true },
  });
  await revoquerLiensEtSessions(tx, membres, le);
  await tx.espaceClientMembre.updateMany({
    where: { clientId: f.absorbeeId, retireLe: null },
    data: { retireLe: le, retireMotif: "fusion" },
  });
}

/**
 * « Défaire » : les personnes rendues perdent l'accès reçu sur la fiche restée. Les membres propres à
 * la fiche restée le gardent, mais leurs sessions se ferment : ouvertes sur un périmètre qui
 * comprenait l'autre fiche, elles repartent d'une nouvelle entrée.
 */
export async function couperAccesAvantDefusion(
  tx: Tx,
  f: {
    readonly absorbeeId: string;
    readonly absorbanteId: string;
    readonly contactsRendus: readonly string[];
  },
): Promise<void> {
  await verrouillerFiches(tx, f.absorbeeId, f.absorbanteId);
  const le = new Date();
  const perdus = {
    OR: [{ clientId: f.absorbeeId }, { contactId: { in: [...f.contactsRendus] } }],
  };
  const membres = await tx.espaceClientMembre.findMany({ where: perdus, select: { id: true } });
  await revoquerLiensEtSessions(tx, membres, le);
  await tx.espaceClientMembre.updateMany({
    where: { ...perdus, retireLe: null },
    data: { retireLe: le, retireMotif: "fusion" },
  });

  const restes = await tx.espaceClientMembre.findMany({
    where: { clientId: f.absorbanteId },
    select: { id: true },
  });
  await tx.espaceClientSession.updateMany({
    where: { membreId: { in: restes.map((m) => m.id) }, revokedAt: null },
    data: { revokedAt: le },
  });
}

export type MotifRetraitAcces =
  "retrait" | "contact_parti" | "fiche_archivee" | "effacement" | "dormant" | "acces_coupes";

/**
 * Retire des membres et révoque TOUS leurs liens et sessions (lot L4). Membres déjà retirés compris
 * pour la révocation ; leur date et leur motif de retrait ne changent pas. Rend le nombre de retraits.
 */
export async function retirerMembresEspaceClient(
  tx: Tx,
  qui: { readonly id: string } | { readonly contactId: string } | { readonly clientId: string },
  motif: MotifRetraitAcces,
): Promise<number> {
  const le = new Date();
  const membres = await tx.espaceClientMembre.findMany({ where: qui, select: { id: true } });
  if (membres.length === 0) return 0;
  await revoquerLiensEtSessions(tx, membres, le);
  const r = await tx.espaceClientMembre.updateMany({
    where: { id: { in: membres.map((m) => m.id) }, retireLe: null },
    data: { retireLe: le, retireMotif: motif },
  });
  return r.count;
}
