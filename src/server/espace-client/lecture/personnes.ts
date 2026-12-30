/**
 * Espace client (ADR 0086, lot L10) : les personnes de l'espace, pour le Responsable SEULEMENT. Trois
 * réponses, à ne jamais confondre : une liste ; `null`, ce rôle ne la voit pas ; une exception, une panne.
 * Rien d'autre que les accès vivants de SA fiche : ni membres retirés, ni motifs, ni journal, ni autre adresse.
 */
import { dayKeyInParis } from "@/lib/calendar-grid";
import { prisma } from "@/lib/prisma";
import { NOM_A_COMPLETER } from "@/server/qualiopi/crm/contact-facturation";
import {
  ROLES_ESPACE_CLIENT,
  type RoleEspaceClient,
} from "@/server/qualiopi/espace-client/acces-membre";

import { NOM_NON_RENSEIGNE } from "../acces/membre";
import { empreinteDeLaListe } from "../acces/regles";
import type { MembreConnecte } from "../acces/session";
import { MAX_AFFICHES } from "./types";

export interface PersonneLue {
  readonly id: string;
  /** Le nom ; pour une invitation en attente, l'adresse invitée. */
  readonly nom: string;
  readonly role: RoleEspaceClient;
  readonly vous: boolean;
  /** `a_renvoyer` : jamais venue, et plus aucun lien ne lui permet d'entrer. */
  readonly etat: "active" | "invitee" | "a_renvoyer";
  readonly derniereConnexionLe: Date | null;
}

export interface MesPersonnes {
  readonly personnes: readonly PersonneLue[];
  /** La liste s'arrête à `MAX_AFFICHES` : elle ne se confirme pas, puisqu'elle n'est pas vue en entier. */
  readonly tronque: boolean;
  /** L'empreinte de CETTE liste, à renvoyer avec « La liste est à jour ». */
  readonly vue: string;
  readonly aRevoir: boolean;
}

/** PURE. Plus de 12 mois entre deux jours de Paris. Le jour anniversaire lui-même ne compte pas. */
export function plusDeDouzeMois(depuis: Date, maintenant: Date): boolean {
  const [annee, ...jour] = dayKeyInParis(depuis).split("-");
  return dayKeyInParis(maintenant) > [Number(annee) + 1, ...jour].join("-");
}

interface DatesDeRevue {
  readonly role: string;
  readonly inviteLe: Date;
  readonly listeConfirmeeLe: Date | null;
}

/** PURE. Depuis la dernière confirmation d'un Responsable vivant, sinon depuis la plus ancienne invitation. */
export function listeARevoir(membres: readonly DatesDeRevue[], maintenant: Date): boolean {
  const confirmations = membres.flatMap((m) =>
    m.role === "responsable" && m.listeConfirmeeLe ? [m.listeConfirmeeLe.getTime()] : [],
  );
  const invitations = membres.map((m) => m.inviteLe.getTime());
  if (invitations.length === 0) return false;
  const reference =
    confirmations.length > 0 ? Math.max(...confirmations) : Math.min(...invitations);
  return plusDeDouzeMois(new Date(reference), maintenant);
}

/** L'adresse INVITÉE de chaque accès en attente, et aucune autre de la même personne. */
async function adressesInvitees(
  clientId: string,
  enAttente: readonly { readonly id: string; readonly emailHash: string }[],
): Promise<ReadonlyMap<string, string>> {
  if (enAttente.length === 0) return new Map();
  const empreintes = enAttente.map((m) => m.emailHash);
  const lus = await prisma.espaceClientMembre.findMany({
    where: { id: { in: enAttente.map((m) => m.id) }, clientId, retireLe: null },
    select: {
      id: true,
      emailHash: true,
      contact: {
        select: {
          adresses: {
            where: { effaceLe: null, emailHash: { in: empreintes } },
            select: { email: true, emailHash: true },
          },
        },
      },
    },
  });
  return new Map(
    lus.flatMap((m) => {
      const invitee = m.contact.adresses.find((a) => a.emailHash === m.emailHash);
      return invitee ? [[m.id, invitee.email] as const] : [];
    }),
  );
}

/** Un nom provisoire de nos fiches n'est jamais montré au client. */
const nomLisible = (nom: string): string => {
  const net = nom.trim();
  return net === "" || net === NOM_A_COMPLETER ? NOM_NON_RENSEIGNE : net;
};

/** Le rôle est une liste fermée en base. Une valeur inconnue est une panne, jamais une ligne tue. */
function roleConnu(role: string): RoleEspaceClient {
  const connu = ROLES_ESPACE_CLIENT.find((r) => r === role);
  if (!connu) throw new Error("rôle inconnu");
  return connu;
}

export async function lirePersonnes(
  membre: Pick<MembreConnecte, "membreId" | "clientId" | "role">,
  maintenant = new Date(),
): Promise<MesPersonnes | null> {
  if (membre.role !== "responsable") return null;
  const { clientId } = membre;
  const lus = await prisma.espaceClientMembre.findMany({
    where: { clientId, retireLe: null },
    orderBy: [{ contact: { nom: "asc" } }, { id: "asc" }],
    take: MAX_AFFICHES,
    select: {
      id: true,
      role: true,
      emailHash: true,
      inviteLe: true,
      derniereConnexionLe: true,
      listeConfirmeeLe: true,
      contact: { select: { nom: true } },
      liens: {
        where: { usedAt: null, revokedAt: null, expiresAt: { gt: maintenant } },
        select: { id: true },
        take: 1,
      },
    },
  });
  const adresses = await adressesInvitees(
    clientId,
    lus.filter((m) => m.derniereConnexionLe === null),
  );
  const personnes = lus.map((m): PersonneLue => {
    const venue = m.derniereConnexionLe !== null;
    return {
      id: m.id,
      nom: adresses.get(m.id) ?? nomLisible(m.contact.nom),
      role: roleConnu(m.role),
      vous: m.id === membre.membreId,
      etat: venue ? "active" : m.liens.length > 0 ? "invitee" : "a_renvoyer",
      derniereConnexionLe: m.derniereConnexionLe,
    };
  });
  return {
    personnes,
    tronque: lus.length >= MAX_AFFICHES,
    vue: empreinteDeLaListe(lus),
    aRevoir: listeARevoir(lus, maintenant),
  };
}
