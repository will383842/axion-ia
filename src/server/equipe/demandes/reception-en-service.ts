// La réception « appel » est réellement en service quand DEUX interrupteurs sont allumés ensemble :
// `equipe.appel_reception` (poser des offres) et `equipe.garde_demandes` (laisser partir les e-mails qui les
// annoncent). Une seule fonction, lue au même endroit par la naissance d'une offre (`garde.ts`) et par le contrôle
// au départ des e-mails (`relecture-au-depart.ts`) : jamais d'offre posée dont l'apporteur ne serait pas averti.
//
// Une offre DÉJÀ POSÉE garde TOUS ses e-mails si l'un des deux interrupteurs est éteint ensuite : `emissionAppelPermise`.
// Module sans `server-only` ni `next/*` : lu par l'app et par le worker.

import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, lireValeur } from "@/server/equipe/interrupteurs";

type DbReglage = {
  siteSetting: {
    findUnique: (args: {
      where: { key: string };
      select: { value: true };
    }) => Promise<{ value: unknown } | null>;
  };
};

/** Lecture d'un interrupteur SANS cache ni repli : LÈVE si la base est muette (contrôles au départ des e-mails). */
export async function interrupteurAllumeOuLeve(db: DbReglage, key: string): Promise<boolean> {
  const l = await db.siteSetting.findUnique({ where: { key }, select: { value: true } });
  return l !== null && lireValeur(l.value).actif;
}

/** Lit un interrupteur : vrai seulement s'il est allumé. */
export type LireInterrupteur = (cle: string) => Promise<boolean>;

/**
 * Vrai seulement si `equipe.garde_demandes` ET `equipe.appel_reception` sont allumés. Par défaut, lecture sans cache
 * dans `db`, qui LÈVE si la base est muette : l'appelant décide (fermé à la naissance, réessai au départ). Un appelant
 * peut fournir son propre lecteur (lecture avec le cache de 30 s des interrupteurs) ; la règle reste la même.
 */
export async function receptionAppelEnService(
  db: DbReglage = prisma as never,
  lire: LireInterrupteur = (cle) => interrupteurAllumeOuLeve(db, cle),
): Promise<boolean> {
  if (!(await lire(CLES_EQUIPE.gardeDemandes))) return false;
  return lire(CLES_EQUIPE.appelReception);
}

// États d'appel nés d'une vraie offre. `attribuee` et `forcee` (écrits par l'attribution de l'équipe) n'en sont pas :
// l'attribution d'une demande reprise sans offre ne pose pas d'offre.
const ETATS_NES_D_UNE_OFFRE: ReadonlySet<string> = new Set([
  "option",
  "essai",
  "contact",
  "echue",
  "close_autre",
]);

/**
 * Une offre est RÉELLEMENT posée sur la demande : la garde est écrite, ou l'état d'appel est un état né d'une offre.
 * Une demande seulement reprise (`repriseAt`) sans offre, par exemple parce que la réception était hors service à la
 * pose, n'en est pas une ; une simple attribution par l'équipe (`attribuee`, `forcee`) non plus.
 */
export function offreDejaPosee(d: {
  appelEtat: string | null;
  gardeJusquAt: Date | null;
  repriseAt?: Date | null;
}): boolean {
  return (
    d.gardeJusquAt !== null || (d.appelEtat !== null && ETATS_NES_D_UNE_OFFRE.has(d.appelEtat))
  );
}

type DbDemande = DbReglage & {
  teamMemberDemande: {
    findUnique: (args: {
      where: { id: string };
      select: { appelEtat: true; gardeJusquAt: true };
    }) => Promise<{ appelEtat: string | null; gardeJusquAt: Date | null } | null>;
  };
};

/**
 * LA règle des e-mails d'appel : la réception est en service (`receptionAppelEnService`) OU une offre est réellement
 * posée sur la demande. Une offre déjà posée garde donc tous ses e-mails (gestes, attribution, rattrapage) même si un
 * interrupteur est éteint ensuite ; aucune NOUVELLE offre n'est posée réception éteinte. Lève si la base est muette.
 */
export async function emissionAppelPermise(
  db: DbDemande,
  demandeId: string,
  lire?: LireInterrupteur,
): Promise<boolean> {
  if (await receptionAppelEnService(db, lire)) return true;
  const d = await db.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: { appelEtat: true, gardeJusquAt: true },
  });
  return d !== null && offreDejaPosee(d);
}
