/**
 * Espace client : les gestes de la console sur un accès existant (ADR 0086, lot L5) : changer le rôle,
 * renvoyer un lien, changer l'adresse. L'APPELANT vérifie qui a le droit de le faire. `clientId` borne
 * chaque geste : le membre d'une autre fiche est « introuvable ».
 *
 * Verrous de L2 et L4 : la fiche, puis le membre, relu après. Deux gestes simultanés passent l'un après
 * l'autre, et le second voit le résultat du premier.
 */
import { z } from "zod";

import { natureAdresse } from "@/lib/email/nature-adresse";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import {
  roleEffectif,
  ROLES_ESPACE_CLIENT,
  type RoleEspaceClient,
} from "@/server/qualiopi/espace-client/acces-membre";
import { hacherToken } from "@/server/qualiopi/tokens/hacher-token";

import { tracerAcces } from "./journal";
import { creerLien, envoyerLien } from "./liens";
import {
  effacementDemande,
  espaceOuvertPourFiche,
  ficheOuvrable,
  SELECT_MEMBRE,
  verrouillerMembre,
  type MembreComplet,
  type Tx,
} from "./membre";
import { estBoitePartagee, FENETRE_LIENS_MS, LIENS_MAX_PAR_MEMBRE_ET_HEURE } from "./regles";

export type RefusModification =
  | "introuvable"
  | "personne_partie"
  | "role_inconnu"
  | "dernier_responsable"
  | "boite_generique"
  | "espace_ferme"
  | "fiche_sans_espace"
  | "adresse_introuvable"
  | "effacement_demande"
  | "adresse_illisible"
  | "adresse_identique"
  | "adresse_deja_invitee"
  | "adresse_d_une_autre_personne"
  | "lien_recent"
  | "trop_de_liens";

interface Refus {
  readonly ok: false;
  readonly refus: RefusModification;
}
const non = (refus: RefusModification): Refus => ({ ok: false, refus });

interface Vise {
  readonly clientId: string;
  readonly membreId: string;
}

/** Le membre sous verrou, s'il a encore accès à CETTE fiche. */
async function membreVivant(tx: Tx, e: Vise): Promise<MembreComplet | Refus> {
  const membre = await verrouillerMembre(tx, e.clientId, e.membreId);
  if (!membre || membre.retireLe !== null) return non("introuvable");
  return roleEffectif(membre) === null ? non("personne_partie") : membre;
}
const estRefus = (x: MembreComplet | Refus): x is Refus => "refus" in x;

/** L'adresse invitée, relue sur la personne : le membre n'en garde que l'empreinte. */
async function adresseInvitee(tx: Tx, membreId: string, empreinte: string): Promise<string | null> {
  const m = await tx.espaceClientMembre.findUnique({
    where: { id: membreId },
    select: {
      contact: {
        select: {
          adresses: { where: { emailHash: empreinte, effaceLe: null }, select: { email: true } },
        },
      },
    },
  });
  return m?.contact.adresses[0]?.email ?? null;
}

// ── Le rôle ──────────────────────────────────────────────────────────────────

/** Le rôle se relit à chaque requête : l'effet est immédiat, sans fermer la connexion. */
export async function changerRole(
  e: Vise & { readonly role: string },
): Promise<{ readonly ok: true; readonly change: boolean } | Refus> {
  const role = ROLES_ESPACE_CLIENT.find((r): r is RoleEspaceClient => r === e.role);
  if (!role) return non("role_inconnu");
  return prisma.$transaction(async (tx) => {
    const membre = await membreVivant(tx, e);
    if (estRefus(membre)) return membre;
    if (membre.role === role) return { ok: true, change: false } as const;
    if (role === "responsable") {
      const adresse = await adresseInvitee(tx, membre.id, membre.emailHash);
      if (adresse === null) return non("adresse_introuvable");
      if (estBoitePartagee(adresse)) return non("boite_generique");
    }
    if (membre.role === "responsable") {
      const autres = await tx.espaceClientMembre.count({
        where: {
          clientId: e.clientId,
          id: { not: membre.id },
          role: "responsable",
          retireLe: null,
          contact: { statut: "actif", partiLe: null },
        },
      });
      if (autres === 0) return non("dernier_responsable");
    }
    await tx.espaceClientMembre.update({ where: { id: membre.id }, data: { role } });
    await tracerAcces(tx, {
      action: "role_change",
      clientId: e.clientId,
      membreId: membre.id,
    });
    return { ok: true, change: true } as const;
  });
}

// ── Les liens ────────────────────────────────────────────────────────────────

/** Un second clic ne doit pas envoyer un second e-mail. */
const ECART_ENTRE_LIENS_MS = 60_000;

async function refusDeLien(
  tx: Tx,
  membreId: string,
  maintenant: Date,
  ecartExige: boolean,
): Promise<RefusModification | null> {
  const liens = await tx.espaceClientLien.findMany({
    where: { membreId, creeLe: { gt: new Date(maintenant.getTime() - FENETRE_LIENS_MS) } },
    select: { creeLe: true, revokedAt: true },
  });
  const recent = (l: (typeof liens)[number]) =>
    l.revokedAt === null && maintenant.getTime() - l.creeLe.getTime() < ECART_ENTRE_LIENS_MS;
  if (ecartExige && liens.some(recent)) return "lien_recent";
  return liens.length >= LIENS_MAX_PAR_MEMBRE_ET_HEURE ? "trop_de_liens" : null;
}

/** L'espace est-il ouvert pour cette fiche ? Exigé avant tout geste qui envoie un e-mail. */
async function refusDEnvoi(tx: Tx, membre: MembreComplet): Promise<RefusModification | null> {
  if (!(await espaceOuvertPourFiche(membre.clientId, tx))) return "espace_ferme";
  return ficheOuvrable(membre.client) ? null : "fiche_sans_espace";
}

/**
 * Envoie, et éteint le lien s'il n'est pas parti : personne ne l'a reçu, et l'on doit pouvoir
 * recommencer tout de suite.
 */
async function envoyerOuEteindre(e: {
  readonly membre: MembreComplet;
  readonly jeton: string;
  readonly adresse: string;
}): Promise<boolean> {
  // L'invitation, même pour un second envoi : l'autre gabarit dit « vous avez demandé un lien ».
  if (await envoyerLien({ ...e, nature: "invitation" })) return true;
  await prisma.espaceClientLien.updateMany({
    where: { tokenHash: hacherToken(e.jeton), usedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return false;
}

export async function renvoyerLien(
  e: Vise,
): Promise<{ readonly ok: true; readonly emailEnFile: boolean } | Refus> {
  const cree = await prisma.$transaction(async (tx) => {
    const membre = await membreVivant(tx, e);
    if (estRefus(membre)) return membre;
    const maintenant = new Date();
    const refus =
      (await refusDEnvoi(tx, membre)) ?? (await refusDeLien(tx, membre.id, maintenant, true));
    if (refus) return non(refus);
    const adresse = await adresseInvitee(tx, membre.id, membre.emailHash);
    if (adresse === null) return non("adresse_introuvable");
    if (await effacementDemande(tx, [membre.emailHash])) return non("effacement_demande");
    const jeton = await creerLien(tx, membre.id, "invitation", maintenant);
    await tracerAcces(tx, {
      action: "lien_envoye",
      clientId: e.clientId,
      membreId: membre.id,
    });
    return { ok: true, membre, jeton, adresse } as const;
  });
  if (!cree.ok) return cree;
  return { ok: true, emailEnFile: await envoyerOuEteindre(cree) };
}

// ── L'adresse ────────────────────────────────────────────────────────────────

const ADRESSE = z.string().trim().email().max(254);

/**
 * L'adresse par laquelle cette personne entre. Ses liens et ses connexions se ferment ; une invitation
 * ne part que si `inviter`. Une adresse nouvelle s'AJOUTE à la personne : l'ancienne reste, et l'adresse
 * de facturation de la fiche ne change pas.
 */
export async function changerAdresse(
  e: Vise & { readonly email: string; readonly inviter: boolean },
): Promise<
  | {
      readonly ok: true;
      readonly adresse: string;
      /** `null` : aucune invitation demandée. */
      readonly emailEnFile: boolean | null;
    }
  | Refus
> {
  const lue = ADRESSE.safeParse(e.email);
  const adresse = lue.success ? normalizeEmail(lue.data) : "";
  const empreinte = hashEmailForLookup(adresse);
  if (empreinte === null) return non("adresse_illisible");

  const fait = await prisma.$transaction(async (tx) => {
    const membre = await membreVivant(tx, e);
    if (estRefus(membre)) return membre;
    const maintenant = new Date();
    if (membre.emailHash === empreinte) return non("adresse_identique");
    if (e.inviter) {
      const refus =
        (await refusDEnvoi(tx, membre)) ?? (await refusDeLien(tx, membre.id, maintenant, false));
      if (refus) return non(refus);
    }
    if (membre.role === "responsable" && estBoitePartagee(adresse)) return non("boite_generique");
    const dejaInvitee = await tx.espaceClientMembre.count({
      where: { clientId: e.clientId, emailHash: empreinte, retireLe: null },
    });
    if (dejaInvitee > 0) return non("adresse_deja_invitee");

    const { contactId } = await tx.espaceClientMembre.findUniqueOrThrow({
      where: { id: membre.id },
      select: { contactId: true },
    });
    // La marque vaut pour la personne : ni sa nouvelle adresse, ni aucune des siennes.
    const portees = await tx.clientContactAdresse.findMany({
      where: { contactId },
      select: { emailHash: true },
    });
    if (await effacementDemande(tx, [empreinte, ...portees.map((a) => a.emailHash)])) {
      return non("effacement_demande");
    }
    const connues = await tx.clientContactAdresse.findMany({
      where: { emailHash: empreinte, contact: { clientId: e.clientId } },
      select: { contactId: true, effaceLe: true },
    });
    const sienne = connues.find((a) => a.contactId === contactId);
    // Une adresse effacée à la demande de la personne ne revient pas par cette porte.
    if (sienne?.effaceLe) return non("adresse_introuvable");
    if (!sienne) {
      // Deux personnes de la fiche à la même adresse : on ne saurait plus qui est qui.
      if (connues.some((a) => a.effaceLe === null)) return non("adresse_d_une_autre_personne");
      await tx.clientContactAdresse.create({
        data: { contactId, email: adresse, emailHash: empreinte, nature: natureAdresse(adresse) },
      });
    }

    // Relu : l'envoi vérifie que la personne porte bien l'adresse invitée.
    const aJour = await tx.espaceClientMembre.update({
      where: { id: membre.id },
      data: { emailHash: empreinte },
      select: SELECT_MEMBRE,
    });
    const aFermer = {
      where: { membreId: membre.id, revokedAt: null },
      data: { revokedAt: maintenant },
    };
    await tx.espaceClientLien.updateMany(aFermer);
    await tx.espaceClientSession.updateMany(aFermer);
    await tracerAcces(tx, {
      action: "adresse_changee",
      clientId: e.clientId,
      membreId: membre.id,
    });
    const jeton = e.inviter ? await creerLien(tx, membre.id, "invitation", maintenant) : null;
    return { ok: true, membre: aJour, jeton } as const;
  });
  if (!fait.ok) return fait;
  const { membre, jeton } = fait;
  const emailEnFile = jeton === null ? null : await envoyerOuEteindre({ membre, jeton, adresse });
  return { ok: true, adresse, emailEnFile };
}
