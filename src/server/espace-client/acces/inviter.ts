/**
 * Espace client : inviter une personne de la fiche (ADR 0086, lot L4). Appelé par la console (L5) puis
 * par un Responsable (L10) : L'APPELANT vérifie qui a le droit d'inviter. Seule porte de création d'un
 * membre.
 */
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  ROLES_ESPACE_CLIENT,
  type RoleEspaceClient,
} from "@/server/qualiopi/espace-client/acces-membre";

import { tracerAcces } from "./journal";
import { creerLien, envoyerLien } from "./liens";
import { espaceOuvertPourFiche, ficheOuvrable, SELECT_MEMBRE, verrouillerFiche } from "./membre";
import { estBoitePartagee } from "./regles";

export type RefusInvitation =
  | "espace_ferme"
  | "role_inconnu"
  | "fiche_sans_espace"
  | "personne_introuvable"
  | "adresse_introuvable"
  | "adresse_partagee"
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
        adresses: { where: { effaceLe: null }, select: { email: true, emailHash: true } },
      },
    });
    if (!contact) return non("personne_introuvable");
    const adresse = contact.adresses.find((a) => a.emailHash === empreinte);
    if (!adresse) return non("adresse_introuvable");
    if (e.role === "responsable" && estBoitePartagee(adresse.email)) return non("boite_generique");

    // Une adresse portée par deux personnes de la fiche ne désigne personne. Les AUTRES adresses de la
    // personne comptent aussi : chacune permet de redemander un lien.
    const partagee = await tx.clientContactAdresse.findFirst({
      where: {
        effaceLe: null,
        contactId: { not: contact.id },
        contact: { clientId: e.clientId },
        OR: [
          { emailHash: empreinte },
          {
            emailHash: { in: contact.adresses.map((a) => a.emailHash) },
            contact: { espaceClientMembres: { some: { retireLe: null } } },
          },
        ],
      },
      select: { id: true },
    });
    if (partagee) return non("adresse_partagee");

    const vivants = await tx.espaceClientMembre.findMany({
      where: { clientId: e.clientId, retireLe: null },
      select: { contactId: true, role: true },
    });
    if (vivants.some((m) => m.contactId === contact.id)) return non("deja_membre");
    if (e.role !== "responsable" && !vivants.some((m) => m.role === "responsable")) {
      return non("responsable_d_abord");
    }

    const membre = await tx.espaceClientMembre.create({
      data: {
        clientId: e.clientId,
        contactId: contact.id,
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
