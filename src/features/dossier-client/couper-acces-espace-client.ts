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

import { reessayerSiInterblocage } from "@/features/questionnaire-preaudit/interblocage";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import type { BaseTransactionnelle, Tx } from "./base";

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

export type MotifRetraitAcces =
  "retrait" | "contact_parti" | "fiche_archivee" | "effacement" | "dormant" | "acces_coupes";

/** Les membres sont DÉJÀ verrouillés par l'appelant. Rend le nombre de retraits. */
async function retirerEtRevoquer(
  tx: Tx,
  membres: readonly { readonly id: string }[],
  motif: MotifRetraitAcces,
): Promise<number> {
  if (membres.length === 0) return 0;
  const le = new Date();
  await revoquerLiensEtSessions(tx, membres, le);
  const r = await tx.espaceClientMembre.updateMany({
    where: { id: { in: membres.map((m) => m.id) }, retireLe: null },
    data: { retireLe: le, retireMotif: motif },
  });
  return r.count;
}

/**
 * Retire des membres et révoque TOUS leurs liens et sessions (lot L4). Membres déjà retirés compris
 * pour la révocation ; leur date et leur motif de retrait ne changent pas. Rend le nombre de retraits.
 * Verrouille la fiche, puis ses membres, comme la fusion.
 */
export async function retirerMembresEspaceClient(
  tx: Tx,
  qui: { readonly clientId: string; readonly id?: string; readonly contactId?: string },
  motif: MotifRetraitAcces,
): Promise<number> {
  await verrouillerFiches(tx, [qui.clientId]);
  await verrouillerMembres(tx, [qui.clientId]);
  const membres = await tx.espaceClientMembre.findMany({ where: { ...qui }, select: { id: true } });
  return retirerEtRevoquer(tx, membres, motif);
}

/**
 * Verrouille une fiche sans bloquer l'ajout d'une facture ou d'une personne. À appeler AVANT de lire ou
 * d'écrire les adresses quand on va en retirer une : une invitation en cours est attendue, donc vue.
 */
export async function verrouillerFichePourAcces(tx: Tx, clientId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM clients WHERE id = ${clientId}::uuid FOR NO KEY UPDATE`;
}

/**
 * Une adresse vient d'être retirée de cette fiche : retire les membres dont la personne ne porte plus
 * l'adresse INVITÉE. À appeler APRÈS le retrait, dans la même transaction. Sans cela, la lecture les
 * refuse, mais l'adresse ressaisie rouvrirait une ancienne session ou un ancien lien. Dernier Responsable
 * compris : l'équipe réinvite la nouvelle adresse. Rend le nombre de retraits.
 */
export async function retirerMembresSansLeurAdresse(tx: Tx, clientId: string): Promise<number> {
  await verrouillerFichePourAcces(tx, clientId);
  await verrouillerMembres(tx, [clientId]);
  const vivants = await tx.espaceClientMembre.findMany({
    where: { clientId, retireLe: null },
    select: {
      id: true,
      emailHash: true,
      contact: { select: { adresses: { where: { effaceLe: null }, select: { emailHash: true } } } },
    },
  });
  const orphelins = vivants.filter(
    (m) => !m.contact.adresses.some((a) => a.emailHash === m.emailHash),
  );
  return retirerEtRevoquer(tx, orphelins, "retrait");
}

/** Au-delà, une fusion en rafale : on rend la main à `reessayerSiInterblocage`. */
const TOURS_MAX = 5;

/**
 * Verrouille les fiches de ces personnes, MÊME SANS MEMBRE : une invitation en cours tient sa fiche, on
 * attend donc sa fin, et la lecture qui suit voit le membre qu'elle a créé. Une fusion validée pendant
 * l'attente a pu déplacer une personne : on relit jusqu'à ce que toutes leurs fiches soient tenues.
 * À appeler en PREMIER dans la transaction : les fiches se verrouillent avant tout le reste (ADR 0086).
 */
export async function verrouillerFichesDesPersonnes(
  tx: Tx,
  contacts: readonly string[],
): Promise<void> {
  if (contacts.length === 0) return;
  const tenues = new Set<string>();
  for (let tour = 0; tour < TOURS_MAX; tour++) {
    const personnes = await tx.clientContact.findMany({
      where: { id: { in: [...contacts] } },
      select: { clientId: true },
    });
    const manquantes = personnes.map((p) => p.clientId).filter((id) => !tenues.has(id));
    if (manquantes.length === 0) return;
    await tx.$queryRaw`SELECT id FROM clients WHERE id = ANY(${manquantes}::uuid[]) ORDER BY id FOR NO KEY UPDATE`;
    for (const id of manquantes) tenues.add(id);
  }
  throw new FichesDeplaceesPendantLeVerrou();
}

/**
 * Ferme l'espace client de ces personnes : membres retirés, liens et sessions révoqués. Rien n'est
 * supprimé, les lignes n'ont ni nom ni adresse. Idempotent. Rend le nombre de retraits.
 */
export async function retirerPersonnesEspaceClient(
  tx: Tx,
  contacts: readonly string[],
  motif: MotifRetraitAcces,
): Promise<number> {
  if (contacts.length === 0) return 0;
  await verrouillerFichesDesPersonnes(tx, contacts);
  await verrouillerMembres(tx, [], contacts);
  const membres = await tx.espaceClientMembre.findMany({
    where: { contactId: { in: [...contacts] } },
    select: { id: true },
  });
  return retirerEtRevoquer(tx, membres, motif);
}

/**
 * Demande d'effacement reçue (adresse prouvée) : ferme l'accès des personnes qui portent cette adresse,
 * et des membres invités à cette adresse, dans toutes les fiches. La marque « effacement demandé » est
 * posée AVANT : une invitation qui commence ensuite est refusée, une invitation commencée est attendue.
 */
export async function fermerEspaceClientPourEmail(
  db: BaseTransactionnelle,
  email: string,
): Promise<number> {
  const empreinte = hashEmailForLookup(email);
  if (!empreinte) return 0;
  return reessayerSiInterblocage(() =>
    db.$transaction(async (tx) => {
      const personnes = await tx.clientContact.findMany({
        where: {
          OR: [
            { adresses: { some: { emailHash: empreinte } } },
            { espaceClientMembres: { some: { emailHash: empreinte } } },
          ],
        },
        select: { id: true },
      });
      return retirerPersonnesEspaceClient(
        tx,
        personnes.map((p) => p.id),
        "effacement",
      );
    }),
  );
}
