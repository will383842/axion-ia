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

import { tracerAcces } from "./journal";
import { creerLien, envoyerLien } from "./liens";
import {
  effacementDemande,
  espaceOuvertPourFiche,
  ficheOuvrable,
  SELECT_MEMBRE,
  verrouillerFiche,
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
  | "responsable_d_abord";

export type ResultatInvitation =
  | { readonly ok: true; readonly membreId: string; readonly emailEnFile: boolean }
  | { readonly ok: false; readonly refus: RefusInvitation };

export async function inviterMembre(e: {
  readonly clientId: string;
  readonly contactId: string;
  /** Une adresse DÉJÀ enregistrée pour cette personne : rien n'est créé ici. */
  readonly email: string;
  readonly role: RoleEspaceClient;
  readonly invitePar: string;
}): Promise<ResultatInvitation> {
  const non = (refus: RefusInvitation) => ({ ok: false, refus }) as const;
  if (!ROLES_ESPACE_CLIENT.includes(e.role)) return non("role_inconnu");
  const empreinte = hashEmailForLookup(e.email);
  if (empreinte === null) return non("adresse_introuvable");

  const cree = await prisma.$transaction(async (tx) => {
    // Deux invitations de la même fiche, ou une fusion en cours : l'une après l'autre.
    await verrouillerFiche(tx, e.clientId);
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
    // La même personne à une AUTRE adresse : elle en change. Son ancien accès est remplacé plus bas, une
    // fois tous les contrôles passés, même si elle est le dernier Responsable.
    const ancien = tous.find((m) => m.contactId === contact.id);
    if (ancien?.emailHash === empreinte) return non("deja_membre");
    const vivants = tous.filter((m) => m !== ancien);
    // Deux personnes de la fiche à la même adresse (doublon né d'une fusion) : la première qui a accès
    // garde l'adresse. L'index unique le refuserait aussi, mais sans le dire clairement.
    if (vivants.some((m) => m.emailHash === empreinte)) return non("adresse_deja_invitee");
    if (e.role !== "responsable" && !vivants.some((m) => m.role === "responsable")) {
      return non("responsable_d_abord");
    }
    if (ancien) {
      await retirerMembresEspaceClient(tx, { clientId: e.clientId, id: ancien.id }, "retrait");
      await tracerAcces(tx, {
        action: "membre_retire",
        clientId: e.clientId,
        membreId: ancien.id,
      });
    }

    const membre = await tx.espaceClientMembre.create({
      data: {
        clientId: e.clientId,
        contactId: contact.id,
        emailHash: empreinte,
        role: e.role,
        invitePar: e.invitePar,
      },
      select: SELECT_MEMBRE,
    });
    const jeton = await creerLien(tx, membre.id, "invitation");
    await tracerAcces(tx, {
      action: "membre_invite",
      clientId: e.clientId,
      membreId: membre.id,
    });
    return { ok: true, membre, jeton, adresse: adresse.email } as const;
  });
  if (!cree.ok) return cree;

  // Après la transaction : un e-mail parti ne se rappelle pas. S'il n'est pas parti, la personne peut
  // demander un lien elle-même, et la console le dit (`emailEnFile`).
  const emailEnFile = await envoyerLien({ ...cree, nature: "invitation" });
  return { ok: true, membreId: cree.membre.id, emailEnFile };
}
