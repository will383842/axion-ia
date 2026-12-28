/**
 * Espace client : inviter une personne de la fiche (ADR 0086, lot L4). Appelé par la console (L5) puis
 * par un Responsable (L10) : L'APPELANT vérifie qui a le droit d'inviter. Seule porte de création d'un
 * membre.
 */
import { retirerMembresEspaceClient } from "@/features/dossier-client/couper-acces-espace-client";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  ROLES_ESPACE_CLIENT,
  type RoleEspaceClient,
} from "@/server/qualiopi/espace-client/acces-membre";

import { tracerAcces, type ActeurAcces } from "./journal";
import { creerLien, envoyerOuEteindre, refusDeLien, type Remise } from "./liens";
import {
  effacementDemande,
  espaceOuvertPourFiche,
  ficheOuvrable,
  responsablesUtilisables,
  SELECT_MEMBRE,
  verrouillerFichePourRetirer,
  type MembreComplet,
  type Tx,
} from "./membre";
import { estBoitePartagee } from "./regles";

export type RefusInvitation =
  | "espace_ferme"
  | "role_inconnu"
  | "fiche_sans_espace"
  | "personne_introuvable"
  | "adresse_introuvable"
  | "adresse_deja_invitee"
  | "effacement_demande"
  | "boite_generique"
  | "deja_membre"
  | "responsable_d_abord"
  | "lien_recent"
  | "trop_de_liens";

export type ResultatInvitation =
  | ({
      readonly ok: true;
      readonly membreId: string;
      /** Le rôle de l'accès que celui-ci remplace (la personne en avait un, à une autre adresse). */
      readonly ancienRole: string | null;
    } & Remise)
  | { readonly ok: false; readonly refus: RefusInvitation };

const non = (refus: RefusInvitation) => ({ ok: false, refus }) as const;

/** Celui qui invite est toujours connu : un compte de la console, ou un membre (L10). */
export type ActeurIdentifie = Extract<ActeurAcces, { readonly id: string }>;

/**
 * LA façon de donner un accès, et de le remplacer quand l'adresse change. L'ancien membre est retiré, daté,
 * ses liens et ses connexions fermés ; un autre est créé. Écraser l'empreinte sur la même ligne perdrait la
 * preuve de l'ancien accès, et la nouvelle adresse passerait pour « déjà connectée ».
 *
 * Retirer PUIS créer : les deux index uniques ne voient que les membres vivants. L'appelant tient le verrou
 * de la fiche et a jugé toutes les règles ; le rôle se garde, donc l'unique Responsable peut changer
 * d'adresse sans laisser sa fiche sans Responsable.
 */
export async function retirerPuisRecreer(
  tx: Tx,
  e: {
    readonly clientId: string;
    readonly contactId: string;
    readonly emailHash: string;
    readonly role: RoleEspaceClient;
    readonly acteur: ActeurIdentifie;
    /** Le membre VIVANT à remplacer ; `null` : cette personne n'a pas d'accès en ce moment. */
    readonly ancienId: string | null;
  },
): Promise<MembreComplet> {
  const { ancienId, acteur, ...acces } = e;
  if (ancienId !== null) {
    // Ce retrait écrit lui-même sa trace.
    const vise = { clientId: e.clientId, id: ancienId };
    await retirerMembresEspaceClient(tx, vise, "retrait", acteur);
  }
  const data = { ...acces, invitePar: acteur.id };
  return tx.espaceClientMembre.create({ data, select: SELECT_MEMBRE });
}

/**
 * L'invitation, DANS la transaction de l'appelant, qui a déjà contrôlé le rôle et calculé `empreinte`.
 * L'e-mail part APRÈS la validation (`envoyerOuEteindre`), jamais ici.
 */
export async function inviterDansTransaction(
  tx: Tx,
  e: {
    readonly clientId: string;
    readonly contactId: string;
    readonly empreinte: string;
    readonly role: RoleEspaceClient;
    readonly acteur: ActeurIdentifie;
    /** `false` : une personne qui a déjà un accès, même à une autre adresse, le garde (`deja_membre`). */
    readonly remplacer: boolean;
  },
) {
  const { empreinte } = e;
  // Deux invitations de la même fiche, ou une fusion en cours : l'une après l'autre.
  // Le verrou d'un retrait : cette invitation peut remplacer un accès.
  await verrouillerFichePourRetirer(tx, e.clientId);
  if (!(await espaceOuvertPourFiche(e.clientId, tx))) return non("espace_ferme");
  const fiche = await tx.client.findUnique({
    where: { id: e.clientId },
    select: SELECT_MEMBRE.client.select,
  });
  if (!fiche || !ficheOuvrable(fiche)) return non("fiche_sans_espace");

  const contact = await tx.clientContact.findFirst({
    where: { id: e.contactId, clientId: e.clientId, statut: "actif", partiLe: null },
    select: {
      id: true,
      adresses: { select: { email: true, emailHash: true, effaceLe: true } },
    },
  });
  if (!contact) return non("personne_introuvable");
  const adresse = contact.adresses.find((a) => a.emailHash === empreinte && !a.effaceLe);
  if (!adresse) return non("adresse_introuvable");
  // Lu APRÈS le verrou de la fiche : une demande d'effacement en cours attend, puis ferme cet accès.
  const portees = contact.adresses.map((a) => a.emailHash);
  if (await effacementDemande(tx, portees)) return non("effacement_demande");
  if (e.role === "responsable" && estBoitePartagee(adresse.email)) return non("boite_generique");

  const tous = await tx.espaceClientMembre.findMany({
    where: { clientId: e.clientId, retireLe: null },
    select: { id: true, contactId: true, emailHash: true, role: true },
  });
  // La même personne à une AUTRE adresse : elle en change, si `remplacer`. Son ancien accès est remplacé
  // plus bas, une fois tous les contrôles passés, même si elle est le dernier Responsable.
  const ancien = tous.find((m) => m.contactId === contact.id);
  if (ancien && (!e.remplacer || ancien.emailHash === empreinte)) return non("deja_membre");
  const vivants = tous.filter((m) => m !== ancien);
  // Deux personnes de la fiche à la même adresse (doublon né d'une fusion) : la première qui a accès
  // garde l'adresse. L'index unique le refuserait aussi, mais sans le dire clairement.
  if (vivants.some((m) => m.emailHash === empreinte)) return non("adresse_deja_invitee");
  const responsables = await responsablesUtilisables(tx, e.clientId);
  if (e.role !== "responsable" && !responsables.some((id) => id !== ancien?.id)) {
    return non("responsable_d_abord");
  }
  const personne = { clientId: e.clientId, contactId: contact.id };
  const plafond = await refusDeLien(tx, personne, new Date(), false);
  if (plafond) return non(plafond);

  const membre = await retirerPuisRecreer(tx, {
    clientId: e.clientId,
    contactId: contact.id,
    emailHash: empreinte,
    role: e.role,
    acteur: e.acteur,
    ancienId: ancien?.id ?? null,
  });
  const jeton = await creerLien(tx, membre.id, "invitation");
  const trace = {
    clientId: e.clientId,
    membreId: membre.id,
    acteur: e.acteur,
  };
  await tracerAcces(tx, { ...trace, action: "membre_invite", role: e.role });
  await tracerAcces(tx, { ...trace, action: "lien_envoye" });
  const ancienRole = ancien?.role ?? null;
  return { ok: true, membre, jeton, adresse: adresse.email, ancienRole } as const;
}

export async function inviterMembre(e: {
  readonly clientId: string;
  readonly contactId: string;
  /** Une adresse DÉJÀ enregistrée pour cette personne : rien n'est créé ici. */
  readonly email: string;
  readonly role: RoleEspaceClient;
  readonly invitePar: string;
}): Promise<ResultatInvitation> {
  if (!ROLES_ESPACE_CLIENT.includes(e.role)) return non("role_inconnu");
  const empreinte = hashEmailForLookup(e.email);
  if (empreinte === null) return non("adresse_introuvable");

  const cree = await prisma.$transaction(async (tx) => {
    return inviterDansTransaction(tx, {
      clientId: e.clientId,
      contactId: e.contactId,
      empreinte,
      role: e.role,
      acteur: { type: "console", id: e.invitePar },
      remplacer: true,
    });
  });
  if (!cree.ok) return cree;

  // Après la transaction : un e-mail parti ne se rappelle pas. S'il n'est pas parti, le lien est éteint,
  // la console le dit, et « Renvoyer un lien » marche aussitôt.
  const { membre, ancienRole } = cree;
  return { ok: true, membreId: membre.id, ancienRole, ...(await envoyerOuEteindre(cree)) };
}
