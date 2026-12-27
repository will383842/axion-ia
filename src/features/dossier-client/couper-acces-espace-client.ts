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

/**
 * Les fiches concernées ont changé entre leur lecture et le verrou (une autre fusion vient d'aboutir).
 * `40001` est le conflit de sérialisation de Postgres : `reessayerSiInterblocage` rejoue alors toute la
 * transaction, qui repart de l'état à jour.
 */
export class FichesDeplaceesPendantLeVerrou extends Error {
  readonly code = "40001";
}

/**
 * Ordre des verrous, toujours le même : les fiches, puis les membres, chacun par identifiant. Une
 * invitation, un déplacement de personne ou une autre fusion attend la fin.
 */
async function verrouillerFiches(tx: Tx, fiches: readonly string[]): Promise<void> {
  await tx.$queryRaw`SELECT id FROM clients WHERE id = ANY(${[...fiches]}::uuid[]) ORDER BY id FOR UPDATE`;
}

/**
 * Verrouille les membres AVANT de révoquer : une session ou un lien créé en même temps tient sa clé
 * étrangère sur le membre. On attend donc sa fin, et la révocation qui suit le voit.
 */
async function verrouillerMembres(
  tx: Tx,
  fiches: readonly string[],
  contacts: readonly string[] = [],
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM espace_client_membres WHERE client_id = ANY(${[...fiches]}::uuid[]) OR contact_id = ANY(${[...contacts]}::uuid[]) ORDER BY id FOR UPDATE`;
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
  await verrouillerFiches(tx, [f.absorbeeId, f.absorbanteId]);
  await verrouillerMembres(tx, [f.absorbeeId]);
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

interface Defusion {
  readonly absorbeeId: string;
  readonly absorbanteId: string;
}

/**
 * La fiche restée, puis celles qui l'ont absorbée depuis (A dans B, puis B dans C : le périmètre de C
 * comprenait A). C'est là, et nulle part ailleurs, que se trouve ce que « Défaire » peut rendre.
 */
async function resteeEtSuivantes(tx: Tx, f: Defusion): Promise<ReadonlySet<string>> {
  const fiches = new Set<string>();
  let fiche: string | undefined = f.absorbanteId;
  while (fiche && fiche !== f.absorbeeId && !fiches.has(fiche)) {
    fiches.add(fiche);
    const suivante: { absorbantId: string } | null = await tx.clientFusion.findFirst({
      where: { absorbeId: fiche, defaiteLe: null },
      select: { absorbantId: true },
    });
    fiche = suivante?.absorbantId;
  }
  return fiches;
}

/**
 * Verrouille la fiche rendue, la fiche restée et celles qui l'ont absorbée depuis ; rend ces deux
 * dernières familles, relues sous verrou. Ensuite, plus aucune fusion ni aucun « Défaire » ne les change.
 */
export async function verrouillerAvantDefusion(tx: Tx, f: Defusion): Promise<ReadonlySet<string>> {
  const lues = await resteeEtSuivantes(tx, f);
  await verrouillerFiches(tx, [f.absorbeeId, ...lues]);
  const restees = await resteeEtSuivantes(tx, f);
  for (const fiche of restees) {
    if (!lues.has(fiche)) throw new FichesDeplaceesPendantLeVerrou();
  }
  return restees;
}

/**
 * « Défaire » : les personnes rendues perdent l'accès reçu depuis la fusion. Les membres propres aux
 * fiches restées le gardent, mais leurs sessions se ferment : ouvertes sur un périmètre qui comprenait
 * la fiche rendue, elles repartent d'une nouvelle entrée. `contactsRendus` ne liste que les personnes
 * que CE « Défaire » rend : une personne déjà rendue à une autre fiche y garde son accès.
 */
export async function couperAccesAvantDefusion(
  tx: Tx,
  f: Defusion & { readonly contactsRendus: readonly string[] },
): Promise<void> {
  const restees = await verrouillerAvantDefusion(tx, f);
  await verrouillerMembres(tx, [f.absorbeeId, ...restees], f.contactsRendus);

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
    where: { clientId: { in: [...restees] } },
    select: { id: true },
  });
  await tx.espaceClientSession.updateMany({
    where: { membreId: { in: restes.map((m) => m.id) }, revokedAt: null },
    data: { revokedAt: le },
  });
}
