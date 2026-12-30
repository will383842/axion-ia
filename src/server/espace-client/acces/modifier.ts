/**
 * Espace client : les gestes de la console sur un accès existant (ADR 0086, lot L5) : changer le rôle,
 * renvoyer un lien, changer l'adresse. L'APPELANT vérifie qui a le droit de le faire. `clientId` borne
 * chaque geste : le membre d'une autre fiche est « introuvable ».
 *
 * Verrous de L2 et L4 : la fiche, puis le membre, relu après. Deux gestes simultanés passent l'un après
 * l'autre, et le second voit le résultat du premier.
 */
import { z } from "zod";

import { retirerMembresEspaceClient } from "@/features/dossier-client/couper-acces-espace-client";
import { domaineDe, natureAdresse, natureDuDomaine } from "@/lib/email/nature-adresse";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import {
  roleEffectif,
  ROLES_ESPACE_CLIENT,
  type RoleEspaceClient,
} from "@/server/qualiopi/espace-client/acces-membre";

import {
  confirmationValable,
  scellerConfirmation,
  type RaisonDeDoute,
} from "./confirmation-adresse";
import { retirerPuisRecreer } from "./inviter";
import { acteurConsole, tracerAcces, type ActeurAcces } from "./journal";
import { creerLien, envoyerOuEteindre, refusDeLien, type Remise } from "./liens";
import {
  effacementDemande,
  empreintesDeLaPersonne,
  espaceOuvertPourFiche,
  estLeDernierResponsable,
  ficheOuvrable,
  responsablesUtilisables,
  verrouillerFichePourRetirer,
  verrouillerMembre,
  type MembreComplet,
  type Tx,
} from "./membre";
import { estBoitePartagee } from "./regles";
import { accesARouvrir } from "./rouvrir";

export type RefusModification =
  | "introuvable"
  | "acces_retire"
  | "non_rouvrable"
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
  | "adresse_non_repetee"
  | "deja_membre"
  | "responsable_d_abord"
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
/** Le compte de la console qui fait le geste : le journal le garde. */
interface Geste extends Vise {
  readonly acteurId: string;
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
  e: Geste & { readonly role: string },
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
    if (await estLeDernierResponsable(tx, membre)) return non("dernier_responsable");
    await tx.espaceClientMembre.update({ where: { id: membre.id }, data: { role } });
    await tracerAcces(tx, {
      action: "role_change",
      clientId: e.clientId,
      membreId: membre.id,
      acteur: acteurConsole(e.acteurId),
      role,
    });
    return { ok: true, change: true } as const;
  });
}

// ── Les liens ────────────────────────────────────────────────────────────────

/** L'espace est-il ouvert pour cette fiche ? Exigé avant tout geste qui envoie un e-mail. */
async function refusDEnvoi(tx: Tx, membre: MembreComplet): Promise<RefusModification | null> {
  if (!(await espaceOuvertPourFiche(membre.clientId, tx))) return "espace_ferme";
  return ficheOuvrable(membre.client) ? null : "fiche_sans_espace";
}

/** Le nouveau lien, DANS la transaction de l'appelant. L'e-mail part APRÈS la validation, jamais ici. */
export async function renvoyerDansTransaction(tx: Tx, e: Vise & { readonly acteur: ActeurAcces }) {
  const membre = await membreVivant(tx, e);
  if (estRefus(membre)) return membre;
  const maintenant = new Date();
  const { contactId } = await tx.espaceClientMembre.findUniqueOrThrow({
    where: { id: membre.id },
    select: { contactId: true },
  });
  const refus =
    (await refusDEnvoi(tx, membre)) ??
    (await refusDeLien(tx, { clientId: e.clientId, contactId }, maintenant, true));
  if (refus) return non(refus);
  const adresse = await adresseInvitee(tx, membre.id, membre.emailHash);
  if (adresse === null) return non("adresse_introuvable");
  // La marque vaut pour la personne : toutes ses adresses, pas seulement l'invitée.
  const portees = await empreintesDeLaPersonne(tx, contactId);
  if (await effacementDemande(tx, [membre.emailHash, ...portees])) {
    return non("effacement_demande");
  }
  const jeton = await creerLien(tx, membre.id, "invitation", maintenant);
  await tracerAcces(tx, {
    action: "lien_envoye",
    clientId: e.clientId,
    membreId: membre.id,
    acteur: e.acteur,
  });
  return { ok: true, membre, jeton, adresse } as const;
}

export async function renvoyerLien(e: Geste): Promise<({ readonly ok: true } & Remise) | Refus> {
  const { clientId, membreId } = e;
  const acteur = acteurConsole(e.acteurId);
  const cree = await prisma.$transaction((tx) =>
    renvoyerDansTransaction(tx, { clientId, membreId, acteur }),
  );
  if (!cree.ok) return cree;
  return { ok: true, ...(await envoyerOuEteindre(cree)) };
}

// ── L'adresse ────────────────────────────────────────────────────────────────

/**
 * Les adresses qu'un Responsable a ajoutées en invitant, et que rien d'autre ne confirme : ni invitation de
 * la console, ni membre actif déjà entré. Elles ne rendent pas leur domaine connu.
 */
async function empreintesNonConfirmees(tx: Tx, clientId: string): Promise<ReadonlySet<string>> {
  const membres = await tx.espaceClientMembre.findMany({
    where: { clientId },
    select: { emailHash: true, invitePar: true, retireLe: true, derniereConnexionLe: true },
  });
  const invitants = membres.flatMap((m) => (m.invitePar === null ? [] : [m.invitePar]));
  const desMembres = await tx.espaceClientMembre.findMany({
    where: { id: { in: invitants } },
    select: { id: true },
  });
  const parUnMembre = new Set(desMembres.map((m) => m.id));
  const parResponsable = (m: (typeof membres)[number]) =>
    m.invitePar !== null && parUnMembre.has(m.invitePar);
  const confirmees = new Set(
    membres
      .filter((m) => !parResponsable(m) || (m.retireLe === null && m.derniereConnexionLe !== null))
      .map((m) => m.emailHash),
  );
  return new Set(membres.filter((m) => !confirmees.has(m.emailHash)).map((m) => m.emailHash));
}

/**
 * Aucune adresse SÛRE de la fiche (console, Calendly confirmé, `contactEmail`, membre actif déjà entré) ne
 * finit comme celle-ci. La console et le Responsable qui invite s'en préviennent, sans refuser. Une
 * messagerie grand public est commune à tout le monde : la partager ne rassure pas.
 */
export async function adresseDunAutreDomaine(
  tx: Tx,
  clientId: string,
  adresse: string,
): Promise<boolean> {
  const adresses = await tx.clientContactAdresse.findMany({
    where: { contact: { clientId }, effaceLe: null },
    select: {
      email: true,
      emailHash: true,
      confirmeeParCalendly: true,
      contact: { select: { origine: true, creeParId: true } },
    },
  });
  const douteuses = await empreintesNonConfirmees(tx, clientId);
  // Une fiche de personne née d'une invitation : « saisie », sans auteur de la console.
  const connues = adresses.filter(
    (a) =>
      a.confirmeeParCalendly ||
      a.contact.origine !== "saisie" ||
      a.contact.creeParId !== null ||
      !douteuses.has(a.emailHash),
  );
  const fiche = await tx.client.findUnique({
    where: { id: clientId },
    select: { contactEmail: true },
  });
  const domaine = domaineDe(adresse);
  const memeFin = [...connues.map((a) => a.email), fiche?.contactEmail ?? ""].some(
    (a) => domaineDe(a) === domaine,
  );
  return !memeFin || natureDuDomaine(domaine) === "perso";
}

const ADRESSE = z.string().trim().email().max(254);

/** Ce qui surprend dans une adresse saisie. Dit la RAISON, jamais la fiche où elle a été trouvée. */
async function raisonsDeDouter(
  tx: Tx,
  e: { clientId: string; adresse: string; empreinte: string; dejaSienne: boolean },
): Promise<RaisonDeDoute[]> {
  const raisons: RaisonDeDoute[] = [];
  // Une fiche fusionnée dans une autre n'est plus « une autre fiche » : ses personnes ont suivi.
  const ailleurs = {
    id: { not: e.clientId },
    fusionsAbsorbee: { none: { defaiteLe: null } },
  };
  const portee =
    (await tx.clientContactAdresse.findFirst({
      where: { emailHash: e.empreinte, effaceLe: null, contact: { client: ailleurs } },
      select: { id: true },
    })) ??
    (await tx.client.findFirst({
      where: { ...ailleurs, contactEmail: e.adresse },
      select: { id: true },
    }));
  if (portee) raisons.push("autre_fiche");
  if (e.dejaSienne) return raisons;

  if (await adresseDunAutreDomaine(tx, e.clientId, e.adresse)) raisons.push("autre_domaine");
  return raisons;
}

interface AConfirmer {
  readonly ok: false;
  readonly refus: "adresse_a_confirmer";
  readonly raisons: readonly RaisonDeDoute[];
  /** À renvoyer avec la case cochée. Ne porte ni adresse, ni nom, ni fiche. */
  readonly confirmation: string;
}

/**
 * Une demande d'effacement a pu arriver entre la lecture de la marque et l'écriture d'une adresse NOUVELLE :
 * elle n'a alors trouvé personne à cette adresse, et n'attend aucun verrou. La marque est posée avant cette
 * recherche : relue une fois l'adresse visible, elle ne peut plus nous échapper. Exportée pour l'invitation
 * par un Responsable (L10) : aucun appelant hors de ce fichier avant elle.
 */
export async function refermerSiEffacementDemande(
  membre: MembreComplet,
  contactId: string,
): Promise<boolean> {
  const portees = await empreintesDeLaPersonne(prisma, contactId);
  if (!(await effacementDemande(prisma, [membre.emailHash, ...portees]))) return false;
  const vise = { clientId: membre.clientId, id: membre.id };
  // Personne n'a demandé ce retrait à la console : il se trace au nom du système.
  await prisma.$transaction((tx) => retirerMembresEspaceClient(tx, vise, "effacement"));
  return true;
}

/**
 * L'adresse par laquelle cette personne entre. L'ancien accès est RETIRÉ et un autre est créé, avec le même
 * rôle (`retirerPuisRecreer`) ; une invitation ne part que si `inviter`. Une adresse nouvelle s'AJOUTE à la
 * personne : l'ancienne reste, et l'adresse de facturation de la fiche ne change pas.
 *
 * `rouvrir` : le geste vient de la liste « à rouvrir », et vise un accès déjà retiré. Il est rejugé sous
 * verrou par la règle de cette liste (`accesARouvrir`), et l'invitation part toujours. Sans lui, un accès
 * retiré reste retiré : la page affichée était périmée, un collègue vient de le couper.
 */
export async function changerAdresse(
  e: Geste & {
    readonly email: string;
    /** La seconde saisie, exigée si l'adresse est nouvelle pour cette personne. */
    readonly emailRepete: string;
    readonly inviter: boolean;
    readonly rouvrir: boolean;
    /** Le sceau rendu par un premier essai, si l'administrateur a coché « j'ai vérifié ». */
    readonly confirmation: string | null;
  },
): Promise<
  | {
      readonly ok: true;
      readonly membreId: string;
      readonly adresse: string;
      /** `null` : aucune invitation demandée. */
      readonly remise: Remise | null;
    }
  | Refus
  | AConfirmer
> {
  const lue = ADRESSE.safeParse(e.email);
  const adresse = lue.success ? normalizeEmail(lue.data) : "";
  const empreinte = hashEmailForLookup(adresse);
  if (empreinte === null) return non("adresse_illisible");

  const fait = await prisma.$transaction(async (tx) => {
    const ancien = await verrouillerMembre(tx, e.clientId, e.membreId, verrouillerFichePourRetirer);
    if (!ancien) return non("introuvable");
    const vivant = ancien.retireLe === null;
    if (vivant === e.rouvrir) return non(vivant ? "non_rouvrable" : "acces_retire");
    const { contactId } = await tx.espaceClientMembre.findUniqueOrThrow({
      where: { id: ancien.id },
      select: { contactId: true },
    });
    const role = roleEffectif({ ...ancien, retireLe: null });
    if (role === null) return non("personne_partie");
    if (vivant && ancien.emailHash === empreinte) return non("adresse_identique");
    if (!vivant) {
      const autre = await tx.espaceClientMembre.count({
        where: { clientId: e.clientId, contactId, retireLe: null },
      });
      if (autre > 0) return non("deja_membre");
      const rouvrables = await accesARouvrir(tx, e.clientId, contactId);
      if (!rouvrables.some((a) => a.id === ancien.id)) return non("non_rouvrable");
      const responsables = await responsablesUtilisables(tx, e.clientId);
      if (role !== "responsable" && responsables.length === 0) return non("responsable_d_abord");
    }
    const maintenant = new Date();
    const inviter = e.inviter || !vivant;
    if (inviter) {
      const refus =
        (await refusDEnvoi(tx, ancien)) ??
        (await refusDeLien(tx, { clientId: e.clientId, contactId }, maintenant, false));
      if (refus) return non(refus);
    }
    if (role === "responsable" && estBoitePartagee(adresse)) return non("boite_generique");
    const dejaInvitee = await tx.espaceClientMembre.count({
      where: { clientId: e.clientId, emailHash: empreinte, retireLe: null },
    });
    if (dejaInvitee > 0) return non("adresse_deja_invitee");

    // La marque vaut pour la personne : ni sa nouvelle adresse, ni aucune des siennes.
    const portees = await empreintesDeLaPersonne(tx, contactId);
    if (await effacementDemande(tx, [empreinte, ...portees])) {
      return non("effacement_demande");
    }
    const connues = await tx.clientContactAdresse.findMany({
      where: { emailHash: empreinte, contact: { clientId: e.clientId } },
      select: { contactId: true, effaceLe: true },
    });
    const sienne = connues.find((a) => a.contactId === contactId);
    // Une adresse effacée à la demande de la personne ne revient pas par cette porte.
    if (sienne?.effaceLe) return non("adresse_introuvable");
    // Deux personnes de la fiche à la même adresse : on ne saurait plus qui est qui.
    if (!sienne && connues.some((a) => a.effaceLe === null)) {
      return non("adresse_d_une_autre_personne");
    }
    if (!sienne && normalizeEmail(e.emailRepete) !== adresse) return non("adresse_non_repetee");

    const dejaSienne = sienne !== undefined;
    const raisons = await raisonsDeDouter(tx, {
      clientId: e.clientId,
      adresse,
      empreinte,
      dejaSienne,
    });
    const doute = {
      acteurId: e.acteurId,
      clientId: e.clientId,
      membreId: ancien.id,
      empreinte,
      raisons,
      rouvrir: e.rouvrir,
    };
    if (raisons.length > 0 && !confirmationValable(e.confirmation, doute, maintenant)) {
      const confirmation = scellerConfirmation(doute, maintenant);
      return { ok: false, refus: "adresse_a_confirmer", raisons, confirmation } as const;
    }

    if (!dejaSienne) {
      await tx.clientContactAdresse.create({
        data: { contactId, email: adresse, emailHash: empreinte, nature: natureAdresse(adresse) },
      });
    }
    const membre = await retirerPuisRecreer(tx, {
      clientId: e.clientId,
      contactId,
      emailHash: empreinte,
      role,
      acteur: { type: "console", id: e.acteurId },
      ancienId: vivant ? ancien.id : null,
    });
    const trace = {
      clientId: e.clientId,
      membreId: membre.id,
      acteur: acteurConsole(e.acteurId),
    };
    // Rouvrir donne un accès à quelqu'un qui n'en avait plus : le journal doit le dire, avec le rôle.
    if (!vivant) await tracerAcces(tx, { ...trace, action: "membre_invite", role });
    await tracerAcces(tx, { ...trace, action: "adresse_changee" });
    const jeton = inviter ? await creerLien(tx, membre.id, "invitation", maintenant) : null;
    if (jeton !== null) await tracerAcces(tx, { ...trace, action: "lien_envoye" });
    return { ok: true, membre, contactId, jeton } as const;
  });
  if (!fait.ok) return fait;
  const { membre, contactId, jeton } = fait;
  if (await refermerSiEffacementDemande(membre, contactId)) return non("effacement_demande");
  const remise = jeton === null ? null : await envoyerOuEteindre({ membre, jeton, adresse });
  return { ok: true, membreId: membre.id, adresse, remise };
}
