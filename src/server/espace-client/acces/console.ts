/**
 * Espace client : ce que l'onglet de la fiche montre, et l'invitation depuis cette fiche (ADR 0086,
 * lot L5). L'APPELANT vérifie le droit. Tout est borné à `clientId`.
 */
import { prisma } from "@/lib/prisma";
import {
  LIBELLE_ROLE_ESPACE_CLIENT,
  roleEffectif,
  ROLES_ESPACE_CLIENT,
  type RoleEspaceClient,
} from "@/server/qualiopi/espace-client/acces-membre";

import { lireEtatEspaceClient } from "../interrupteur";
import { avertissementAdresse, type AvertissementAdresse } from "./avertissements";
import { inviterMembre, type ResultatInvitation } from "./inviter";
import type { ActionAcces, MotifDeRetrait } from "./journal";
import {
  espaceOuvertPourFiche,
  ficheOuvrable,
  responsablesUtilisables,
  SELECT_MEMBRE,
} from "./membre";
import { estBoitePartagee } from "./regles";
import { accesARouvrir } from "./rouvrir";

export const CHOIX_DE_ROLE = ROLES_ESPACE_CLIENT.map((value) => ({
  value,
  label: LIBELLE_ROLE_ESPACE_CLIENT[value],
}));

export const estRoleConnu = (role: string): role is RoleEspaceClient =>
  ROLES_ESPACE_CLIENT.some((r) => r === role);

const LIBELLE_MOTIF: Readonly<Record<MotifDeRetrait, string>> = {
  retrait: "Accès retiré par nos soins",
  contact_parti: "A quitté l'entreprise",
  fusion: "Fiche fusionnée avec une autre",
  fiche_archivee: "Fiche archivée",
  effacement: "Données personnelles effacées",
  dormant: "Aucune visite depuis 12 mois",
  acces_coupes: "Tous les accès de l'entreprise ont été coupés",
  entreprise_changee: "La fiche a changé d'entreprise ou de type",
};
const libelleMotif = (motif: string | null): string =>
  LIBELLE_MOTIF[motif as MotifDeRetrait] ?? "Accès retiré";

/** Retiré depuis l'espace client (L10), pas par l'équipe. */
const RETRAIT_PAR_UN_MEMBRE = "Accès retiré par un Responsable de l'entreprise";
const DEPART_VOLONTAIRE = "A quitté l'espace client";
const libelleRetraitParUnMembre = (membreId: string | null, acteurId: string | null): string =>
  membreId === acteurId ? DEPART_VOLONTAIRE : RETRAIT_PAR_UN_MEMBRE;

const MEMBRES_MAX = 200;
const RETIRES_MAX = 50;
const CONTACTS_MAX = 300;

export interface MembreDeLaListe {
  readonly id: string;
  readonly nom: string;
  readonly role: string;
  readonly roleLibelle: string;
  /** `fermee` (personne partie) et `sans_adresse` : l'accès ne vaut déjà plus rien. */
  readonly etat: "invitee" | "active" | "fermee" | "sans_adresse";
  readonly inviteLe: Date;
  readonly derniereConnexionLe: Date | null;
  /** `null` : l'adresse invitée a été effacée de la fiche. */
  readonly email: string | null;
  readonly avertissement: AvertissementAdresse | null;
}

export interface AccesRetire {
  readonly id: string;
  readonly nom: string;
  readonly roleLibelle: string;
  readonly motif: string;
  readonly retireLe: Date;
  readonly derniereConnexionLe: Date | null;
}

/** Accès fermé d'une personne toujours là, dont la fiche n'a plus d'adresse libre : on lui en donne une. */
export interface AccesARouvrir {
  readonly id: string;
  readonly nom: string;
  readonly roleLibelle: string;
}

export interface PersonneInvitable {
  readonly adresseId: string;
  readonly nom: string;
  readonly email: string;
  readonly avertissement: AvertissementAdresse | null;
}

export interface EspaceDeLaFiche {
  readonly etat: "ferme" | "essai" | "ouvert";
  /** Faux pour un particulier, une fiche archivée ou fusionnée dans une autre. */
  readonly ficheOuvrable: boolean;
  /** Un Responsable CAPABLE d'entrer : ni parti, ni sans adresse. */
  readonly aUnResponsable: boolean;
  readonly membres: readonly MembreDeLaListe[];
  readonly retires: readonly AccesRetire[];
  readonly aRouvrir: readonly AccesARouvrir[];
  readonly invitables: readonly PersonneInvitable[];
  /** L'adresse proposée pour le premier Responsable : celle du contact de facturation. */
  readonly propose: string | null;
}

export const libelleRole = (role: string): string =>
  estRoleConnu(role) ? LIBELLE_ROLE_ESPACE_CLIENT[role] : "Rôle inconnu";

/** Lecture seule. */
export async function lireEspaceDeLaFiche(clientId: string): Promise<EspaceDeLaFiche> {
  const [reglage, ouvert, client, responsables, vivants, retires, contacts, aRouvrir] =
    await Promise.all([
      lireEtatEspaceClient(),
      espaceOuvertPourFiche(clientId),
      prisma.client.findUnique({ where: { id: clientId }, select: SELECT_MEMBRE.client.select }),
      responsablesUtilisables(prisma, clientId),
      prisma.espaceClientMembre.findMany({
        where: { clientId, retireLe: null },
        orderBy: [{ inviteLe: "asc" }, { id: "asc" }],
        take: MEMBRES_MAX,
        select: {
          ...SELECT_MEMBRE,
          contactId: true,
          inviteLe: true,
          derniereConnexionLe: true,
          contact: {
            select: {
              ...SELECT_MEMBRE.contact.select,
              adresses: { where: { effaceLe: null }, select: { email: true, emailHash: true } },
            },
          },
        },
      }),
      prisma.espaceClientMembre.findMany({
        where: { clientId, retireLe: { not: null } },
        orderBy: { retireLe: "desc" },
        take: RETIRES_MAX,
        select: {
          id: true,
          contactId: true,
          role: true,
          retireLe: true,
          retireMotif: true,
          derniereConnexionLe: true,
          contact: { select: { nom: true } },
        },
      }),
      prisma.clientContact.findMany({
        where: {
          clientId,
          statut: "actif",
          partiLe: null,
          espaceClientMembres: { none: { clientId, retireLe: null } },
        },
        orderBy: [{ estContactFacturation: "desc" }, { nom: "asc" }],
        take: CONTACTS_MAX,
        select: {
          id: true,
          nom: true,
          estContactFacturation: true,
          adresses: {
            where: { effaceLe: null },
            orderBy: { ajouteeLe: "asc" },
            select: { id: true, email: true, emailHash: true },
          },
        },
      }),
      accesARouvrir(prisma, clientId),
    ]);

  // Par membre, sans `clientId` : ces accès sont ceux de cette fiche. Journal illisible : la liste reste.
  const parUnMembre = new Map(
    (
      await prisma.espaceClientJournal
        .findMany({
          where: {
            membreId: { in: retires.map((m) => m.id) },
            action: "membre_retire",
            acteurType: "membre",
          },
          select: { membreId: true, acteurId: true },
        })
        .catch(() => [])
    ).map((l) => [l.membreId, libelleRetraitParUnMembre(l.membreId, l.acteurId)]),
  );

  const prises = new Set(vivants.map((m) => m.emailHash));
  const libres = contacts.map((c) => ({
    ...c,
    adresses: c.adresses.filter((a) => !prises.has(a.emailHash)),
  }));
  // Du plus récent au plus ancien : le premier de chaque personne est son dernier accès.
  const dernierRetrait = new Map([...retires].reverse().map((m) => [m.contactId, m.id]));
  const ontUnAcces = new Set(vivants.map((m) => m.contactId));
  // Une boîte partagée ne peut pas être Responsable : ne pas la proposer d'office.
  const propose = libres
    .find((c) => c.estContactFacturation)
    ?.adresses.find((a) => !estBoitePartagee(a.email));

  return {
    etat: ouvert ? "ouvert" : reglage === "essai" ? "essai" : "ferme",
    ficheOuvrable: client !== null && ficheOuvrable(client),
    aUnResponsable: responsables.length > 0,
    membres: vivants.map((m) => {
      const email = m.contact.adresses.find((a) => a.emailHash === m.emailHash)?.email ?? null;
      return {
        id: m.id,
        nom: m.contact.nom,
        role: m.role,
        roleLibelle: libelleRole(m.role),
        etat:
          roleEffectif(m) === null
            ? "fermee"
            : email === null
              ? "sans_adresse"
              : m.derniereConnexionLe === null
                ? "invitee"
                : "active",
        inviteLe: m.inviteLe,
        derniereConnexionLe: m.derniereConnexionLe,
        email,
        avertissement: email === null ? null : avertissementAdresse(email),
      };
    }),
    retires: retires.flatMap((m) =>
      m.retireLe === null
        ? []
        : [
            {
              id: m.id,
              nom: m.contact.nom,
              roleLibelle: libelleRole(m.role),
              motif:
                m.retireMotif === "retrait" &&
                (ontUnAcces.has(m.contactId) || dernierRetrait.get(m.contactId) !== m.id)
                  ? "Remplacé par un nouvel accès"
                  : (parUnMembre.get(m.id) ?? libelleMotif(m.retireMotif)),
              retireLe: m.retireLe,
              derniereConnexionLe: m.derniereConnexionLe,
            },
          ],
    ),
    aRouvrir: aRouvrir.map((a) => ({ id: a.id, nom: a.nom, roleLibelle: libelleRole(a.role) })),
    invitables: libres.flatMap((c) =>
      c.adresses.map((a) => ({
        adresseId: a.id,
        nom: c.nom,
        email: a.email,
        avertissement: avertissementAdresse(a.email),
      })),
    ),
    propose: propose?.id ?? null,
  };
}

// ── Le journal ───────────────────────────────────────────────────────────────

const LIBELLE_ACTION: Readonly<Record<ActionAcces, string>> = {
  lien_demande: "Nouveau lien demandé",
  // « Créé », pas « reçu » : l'échec d'un e-mail se lit dans « E-mails envoyés ».
  lien_envoye: "Lien créé pour l'envoi",
  connexion: "Connexion",
  membre_invite: "Accès donné",
  membre_retire: "Accès fermé",
  role_change: "Rôle changé",
  adresse_changee: "Adresse d'accès changée",
  acces_coupes: "Tous les accès coupés",
  piece_ouverte: "Pièce ouverte",
  changement_espace: "Changement d'espace",
};
const JOURNAL_MAX = 50;

export interface LigneDuJournal {
  readonly id: string;
  readonly le: Date;
  readonly action: string;
  /** Le rôle donné, ou le motif du retrait. */
  readonly precision: string | null;
  /** `null` : le geste vise toute la fiche. */
  readonly personne: string | null;
  readonly auteur: string;
  /** Un Responsable retiré par un autre membre : montré sans déplier le journal. */
  readonly aSignaler?: true;
}

/**
 * Les 50 dernières lignes de CETTE fiche, et TOUS les retraits de Responsables faits par un membre, même
 * plus anciens : sans plafond, sinon des retraits de lecteurs en série feraient sortir la ligne à signaler. Le journal ne porte que des identifiants : les noms se lisent
 * ici, au moment d'afficher. Lecture seule, réservée à la console : l'entreprise ne voit jamais ce journal.
 */
export async function lireJournalDeLaFiche(clientId: string): Promise<readonly LigneDuJournal[]> {
  const orderBy = [{ creeLe: "desc" as const }, { id: "desc" as const }];
  const parMembre = { clientId, action: "membre_retire", acteurType: "membre" };
  const [dernieres, retires] = await Promise.all([
    prisma.espaceClientJournal.findMany({ where: { clientId }, orderBy, take: JOURNAL_MAX }),
    prisma.espaceClientJournal.findMany({
      where: { ...parMembre, membreId: { not: null } },
      select: { membreId: true },
      distinct: ["membreId"],
    }),
  ]);
  // Le rôle se lit par identifiant, sans `clientId` : une fusion a pu emmener la personne ailleurs.
  const responsablesRetires = await prisma.espaceClientMembre.findMany({
    where: { id: { in: retires.flatMap((l) => l.membreId ?? []) }, role: "responsable" },
    select: { id: true },
  });
  const retraits = await prisma.espaceClientJournal.findMany({
    where: { ...parMembre, membreId: { in: responsablesRetires.map((m) => m.id) } },
    orderBy,
  });
  const vues = new Set(dernieres.map((l) => l.id));
  const plusAnciens = retraits.filter((l) => !vues.has(l.id));
  const lignes = [...dernieres, ...plusAnciens];
  const auteurs = (type: string) =>
    lignes.flatMap((l) => (l.acteurType === type && l.acteurId !== null ? [l.acteurId] : []));
  const membres = [...lignes.flatMap((l) => l.membreId ?? []), ...auteurs("membre")];
  // Par identifiant, sans `clientId` : une fusion a pu emmener la personne sur une autre fiche.
  const [personnes, comptes] = await Promise.all([
    prisma.espaceClientMembre.findMany({
      where: { id: { in: [...new Set(membres)] } },
      select: { id: true, role: true, contact: { select: { nom: true } } },
    }),
    prisma.adminUser.findMany({
      where: { id: { in: [...new Set(auteurs("console"))] } },
      select: { id: true, name: true },
    }),
  ]);
  const nomDuMembre = new Map(personnes.map((m) => [m.id, m.contact.nom]));
  const responsables = new Set(personnes.flatMap((m) => (m.role === "responsable" ? [m.id] : [])));
  const nomDuCompte = new Map(comptes.map((c) => [c.id, c.name]));
  const auteur = (type: string, id: string | null): string => {
    if (type === "systeme") return "automatique";
    if (type === "public") return "depuis la page de connexion";
    return (type === "membre" ? nomDuMembre : nomDuCompte).get(id ?? "") ?? "compte supprimé";
  };
  const parUnMembre = (l: (typeof lignes)[number]) =>
    l.action === "membre_retire" && l.acteurType === "membre";
  const aSignaler = (l: (typeof lignes)[number]) =>
    parUnMembre(l) && l.membreId !== l.acteurId && responsables.has(l.membreId ?? "");
  const gardees = [...dernieres, ...plusAnciens.filter(aSignaler)];
  return gardees.map((l) => ({
    ...(aSignaler(l) ? { aSignaler: true as const } : {}),
    id: l.id,
    le: l.creeLe,
    action: LIBELLE_ACTION[l.action as ActionAcces] ?? "Geste inconnu",
    precision:
      l.role !== null
        ? libelleRole(l.role)
        : parUnMembre(l)
          ? libelleRetraitParUnMembre(l.membreId, l.acteurId)
          : l.motif !== null
            ? libelleMotif(l.motif)
            : null,
    personne: l.membreId === null ? null : (nomDuMembre.get(l.membreId) ?? "Personne introuvable"),
    auteur: auteur(l.acteurType, l.acteurId),
  }));
}

/**
 * Inviter une personne choisie dans la liste de CETTE fiche. L'adresse d'une autre fiche est
 * introuvable ; toutes les règles restent dans `inviterMembre`, relues sous verrou.
 */
export async function inviterDepuisLaFiche(e: {
  readonly clientId: string;
  readonly adresseId: string;
  readonly role: RoleEspaceClient;
  readonly invitePar: string;
}): Promise<{ readonly resultat: ResultatInvitation; readonly email: string | null }> {
  const adresse = await prisma.clientContactAdresse.findFirst({
    where: { id: e.adresseId, effaceLe: null, contact: { clientId: e.clientId } },
    select: { email: true, contactId: true },
  });
  if (!adresse) return { resultat: { ok: false, refus: "personne_introuvable" }, email: null };
  const resultat = await inviterMembre({
    clientId: e.clientId,
    contactId: adresse.contactId,
    email: adresse.email,
    role: e.role,
    invitePar: e.invitePar,
  });
  return { resultat, email: adresse.email };
}
