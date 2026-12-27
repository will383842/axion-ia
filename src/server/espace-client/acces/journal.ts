/**
 * Espace client : le journal des accès (ADR 0086, lot L6). SEUL écrivain de `espace_client_journal`, table
 * en ajout seul (un déclencheur refuse de réécrire). Rien ici ne lit ni ne supprime.
 *
 * Le type interdit ce que le journal ne doit jamais porter : ni jeton, ni adresse, ni nom, ni IP, ni titre.
 * Les mêmes règles sont en base (CHECK).
 */
import type { RoleEspaceClient } from "@/server/qualiopi/espace-client/acces-membre";

import type { Prisma } from "../../../../prisma/generated/client";

/** Pourquoi un membre a été retiré : la même liste que `espace_client_membres.retire_motif`. */
export const MOTIFS_DE_RETRAIT = [
  "retrait",
  "contact_parti",
  "fusion",
  "fiche_archivee",
  "effacement",
  "dormant",
  "acces_coupes",
  /** SIREN remplacé ou vidé, SIRET d'une autre entreprise, changement de type. */
  "entreprise_changee",
] as const;
export type MotifDeRetrait = (typeof MOTIFS_DE_RETRAIT)[number];

/** `public` : celui qui saisit une adresse pour redemander un lien. Rien ne prouve qui il est. */
export type ActeurAcces =
  | { readonly type: "membre" | "console"; readonly id: string }
  | { readonly type: "systeme" | "public" };

export const SYSTEME: ActeurAcces = { type: "systeme" };

/** Le compte de la console, ou `systeme` quand aucun n'est connu (geste automatique). */
export const acteurConsole = (id: string | null | undefined): ActeurAcces =>
  id ? { type: "console", id } : SYSTEME;

/** Ce que chaque action porte, et rien d'autre. */
interface ParAction {
  readonly lien_demande: object;
  /** Lien créé et confié à l'envoi. Un e-mail non parti se lit au journal des e-mails. */
  readonly lien_envoye: object;
  readonly connexion: object;
  readonly membre_invite: { readonly role: RoleEspaceClient };
  readonly membre_retire: { readonly motif: MotifDeRetrait };
  readonly role_change: { readonly role: RoleEspaceClient };
  readonly adresse_changee: object;
  /** « Couper tous les accès » : la fiche entière. Chaque membre retiré a aussi sa ligne. */
  readonly acces_coupes: object;
  /** Sans émetteur avant la lecture des pièces (L7). Jamais le titre. */
  readonly piece_ouverte: { readonly pieceType: string; readonly pieceId: string };
  /** Sans émetteur : passer d'une entreprise à une autre. */
  readonly changement_espace: object;
}
export type ActionAcces = keyof ParAction;

export type EvenementAcces = {
  readonly [A in ActionAcces]: {
    readonly action: A;
    readonly clientId: string;
    readonly membreId: A extends "acces_coupes" ? null : string;
    readonly acteur: ActeurAcces;
  } & ParAction[A];
}[ActionAcces];

/** À appeler DANS la transaction de l'acte tracé : sans trace, pas d'acte. */
export async function tracerAcces(
  tx: Pick<Prisma.TransactionClient, "espaceClientJournal">,
  e: EvenementAcces,
): Promise<void> {
  await tx.espaceClientJournal.create({
    data: {
      action: e.action,
      clientId: e.clientId,
      membreId: e.membreId,
      acteurType: e.acteur.type,
      acteurId: "id" in e.acteur ? e.acteur.id : null,
      motif: "motif" in e ? e.motif : null,
      role: "role" in e ? e.role : null,
      pieceType: "pieceType" in e ? e.pieceType : null,
      pieceId: "pieceId" in e ? e.pieceId : null,
    },
    select: { id: true },
  });
}
