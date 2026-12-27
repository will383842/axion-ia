/**
 * Espace client : lire un membre et dire si son accès est ouvert, MAINTENANT (ADR 0086, lot L4).
 *
 * Tout passe par `accesOuvert`, à chaque requête, sur une ligne relue en base. Rien n'est gardé en
 * session : ni le rôle, ni le statut de la personne, ni l'état de la fiche.
 */
import { estClientTestInterne } from "@/features/dossier-client/client-test";
import { prisma } from "@/lib/prisma";
import { roleEffectif, type RoleEspaceClient } from "@/server/qualiopi/espace-client/acces-membre";

import { lireEtatEspaceClient, ouvertPour } from "../interrupteur";
import type { Prisma } from "../../../../prisma/generated/client";

export type Tx = Prisma.TransactionClient;

export const SELECT_MEMBRE = {
  id: true,
  clientId: true,
  emailHash: true,
  role: true,
  retireLe: true,
  contact: {
    select: {
      clientId: true,
      statut: true,
      partiLe: true,
      nom: true,
      prenom: true,
      nomFamille: true,
      // Les empreintes seules : l'adresse invitée est-elle encore la sienne ?
      adresses: { where: { effaceLe: null }, select: { emailHash: true } },
    },
  },
  client: {
    select: {
      type: true,
      raisonSociale: true,
      profil: { select: { archiveLe: true } },
      fusionsAbsorbee: { where: { defaiteLe: null }, select: { id: true }, take: 1 },
    },
  },
} as const satisfies Prisma.EspaceClientMembreSelect;

export type MembreComplet = Prisma.EspaceClientMembreGetPayload<{ select: typeof SELECT_MEMBRE }>;

/** Une fiche absorbée, archivée ou passée en particulier n'a pas d'espace (ADR 0086, Q6). */
export function ficheOuvrable(
  client: Pick<MembreComplet["client"], "type" | "profil" | "fusionsAbsorbee">,
): boolean {
  return (
    client.type === "entreprise" &&
    client.fusionsAbsorbee.length === 0 &&
    (client.profil?.archiveLe ?? null) === null
  );
}

/** La personne porte encore l'adresse invitée, non effacée. Une autre adresse ne suffit pas (ADR 0086). */
function porteLAdresseInvitee(membre: MembreComplet): boolean {
  return membre.contact.adresses.some((a) => a.emailHash === membre.emailHash);
}

type Lecteur = Pick<Tx, "setting" | "clientTestInterne">;

/** L'interrupteur est-il ouvert pour CETTE fiche ? La fiche de test n'est lue qu'en `essai`. */
export async function espaceOuvertPourFiche(
  clientId: string,
  db: Lecteur = prisma,
): Promise<boolean> {
  const etat = await lireEtatEspaceClient(db);
  return ouvertPour(etat, etat === "essai" && (await estClientTestInterne(db, clientId)));
}

/** Le rôle si l'accès est ouvert, sinon `null` : membre, personne, adresse, fiche, puis interrupteur. */
export async function accesOuvert(
  membre: MembreComplet,
  db: Lecteur = prisma,
): Promise<RoleEspaceClient | null> {
  const role = roleEffectif(membre);
  if (role === null || !porteLAdresseInvitee(membre) || !ficheOuvrable(membre.client)) return null;
  return (await espaceOuvertPourFiche(membre.clientId, db)) ? role : null;
}

/**
 * Une demande d'effacement a été reçue pour l'une de ces adresses : ni invitation, ni nouveau lien
 * (`server/rgpd/ecarter-au-lieu-d-effacer.ts`). La marque ne se retire jamais.
 */
export async function effacementDemande(
  tx: Pick<Tx, "emailOpposition">,
  empreintes: readonly string[],
): Promise<boolean> {
  const marque = await tx.emailOpposition.findFirst({
    where: { emailHash: { in: [...empreintes] }, effacementDemandeLe: { not: null } },
    select: { id: true },
  });
  return marque !== null;
}

/** « Camille D. » : de quoi se reconnaître. `nom` ne se découpe jamais (schéma) : sans prénom, il reste entier. */
export function nomAffiche(c: MembreComplet["contact"]): string {
  const prenom = c.prenom?.trim();
  if (!prenom) return c.nom.trim();
  const famille = c.nomFamille?.trim();
  return famille ? `${prenom} ${famille.charAt(0).toUpperCase()}.` : prenom;
}

/**
 * Verrouille la fiche : une entrée, une invitation, un retrait et une fusion passent l'un après
 * l'autre. `NO KEY UPDATE` attend la fusion (`FOR UPDATE`) sans bloquer l'ajout d'une facture.
 */
export async function verrouillerFiche(tx: Tx, clientId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM clients WHERE id = ${clientId}::uuid FOR NO KEY UPDATE`;
}

/**
 * Avant de créer un lien ou une session : la fiche, puis le membre, toujours dans cet ordre (ADR 0086).
 * Rend le membre relu APRÈS les verrous, ou `null` s'il n'est pas (ou plus) de cette fiche.
 */
export async function verrouillerMembre(
  tx: Tx,
  clientId: string,
  membreId: string,
): Promise<MembreComplet | null> {
  await verrouillerFiche(tx, clientId);
  await tx.$queryRaw`SELECT id FROM espace_client_membres WHERE id = ${membreId}::uuid FOR UPDATE`;
  return tx.espaceClientMembre.findFirst({
    where: { id: membreId, clientId },
    select: SELECT_MEMBRE,
  });
}
