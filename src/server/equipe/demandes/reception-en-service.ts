// La réception « appel » est réellement en service quand DEUX interrupteurs sont allumés ensemble :
// `equipe.appel_reception` (poser des offres) et `equipe.garde_demandes` (laisser partir les e-mails qui les
// annoncent). Une seule fonction, lue au même endroit par la naissance d'une offre (`garde.ts`) et par le contrôle
// au départ des e-mails (`relecture-au-depart.ts`) : jamais d'offre posée dont l'apporteur ne serait pas averti.
//
// Une offre DÉJÀ POSÉE garde ses e-mails si l'un des deux interrupteurs est éteint ensuite : `offreDejaPosee`.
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

async function allume(db: DbReglage, key: string): Promise<boolean> {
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
  lire: LireInterrupteur = (cle) => allume(db, cle),
): Promise<boolean> {
  if (!(await lire(CLES_EQUIPE.gardeDemandes))) return false;
  return lire(CLES_EQUIPE.appelReception);
}

/** Une offre est déjà posée sur la demande : ses e-mails ne dépendent plus des interrupteurs. */
export function offreDejaPosee(d: {
  appelEtat: string | null;
  gardeJusquAt: Date | null;
  repriseAt: Date | null;
}): boolean {
  return d.appelEtat !== null || d.gardeJusquAt !== null || d.repriseAt !== null;
}
