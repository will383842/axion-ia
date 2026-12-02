/**
 * File d'attente (art. 3.5) — le rang suivant n'est prévenu qu'à une NOUVELLE fin d'occupation après
 * l'écartement du rang précédent (Q-F1). Règle UNIQUE, partagée par le passage quotidien
 * (`file-attente.ts`) et par la console (`presentations.ts`).
 *
 * Une ligne qui vise tout le SIREN (`siret` null) doit voir les écarts de TOUS ses établissements :
 * filtrer sur la seule clé `[siren]` raterait un rang 1 posé sur un SIRET, et le rang suivant serait
 * prévenu dès le lendemain de l'écartement, sans attendre une nouvelle période libre. On filtre donc
 * par SIREN (le SIREN et tous ses SIRET) quand `siret` est null, et par SIRET + SIREN sinon.
 *
 * ⚠️ Atteint par le WORKER : aucun `server-only`.
 */

import { prisma as prismaGlobal } from "@/lib/prisma";
import type { prisma } from "@/lib/prisma";

import { tableAbsente } from "./reservation-presentation";

type Db = Pick<typeof prisma, "declarationEnAttente" | "presentationEntreprise"> & {
  priseEnChargeSociete?: unknown;
};

type DelegueSociete = {
  findMany: (a: {
    where: Record<string, unknown>;
    select: Record<string, unknown>;
    take: number;
  }) => Promise<unknown[]>;
};

/**
 * Un rang déjà écarté (`effacee`, `redeclaree`) sur ce périmètre l'a été à une fin d'occupation : le
 * rang suivant attend la PROCHAINE. Vrai s'il n'y a eu aucun écart avant lui, ou si une occupation est
 * née depuis (et, l'entreprise étant libre, s'est terminée).
 */
export async function avoirEuUneFinDOccupationDepuisLEcartement(
  db: Db,
  l: { siren: string; siret: string | null; recueAt: Date },
): Promise<boolean> {
  const ecartes = (await db.declarationEnAttente.findMany({
    where: {
      siren: l.siren,
      // Tout le SIREN : le SIREN seul ET chaque SIRET de l'entreprise. La clé `[siren]` seule ne
      // verrait pas un rang 1 posé sur un SIRET.
      ...(l.siret === null ? {} : { cleFile: { in: [l.siret, l.siren] } }),
      statut: { in: ["effacee", "redeclaree"] },
      recueAt: { lt: l.recueAt },
    },
    select: { clotureeAt: true },
    orderBy: { clotureeAt: "desc" },
    take: 1,
  })) as Array<{ clotureeAt: Date | null }>;
  const dernier = ecartes[0]?.clotureeAt;
  if (!dernier) return true;
  const occupation = await db.presentationEntreprise.findMany({
    where: {
      siren: l.siren,
      statut: { in: ["reservee", "confirmee", "terminee"] },
      recueAt: { gte: dernier },
    },
    select: { id: true },
    take: 1,
  });
  if (occupation.length > 0) return true;
  // Art. 3.5, l. 214 : une prise en charge de la Société née depuis l'écartement compte aussi (comme
  // `perimetreOccupe`). Délégué absent ou table absente : aucune. Même périmètre que la clé de file.
  // ⚠️ Le filtre SIRET ci-dessous (`siret` OU `null`) est VOULU : il s'aligne sur `cleFile`, la clé
  // de file (un rang posé sur un SIRET ne voit que ce SIRET et le SIREN seul). Ne PAS l'harmoniser
  // avec `memePerimetre` / `priseEnChargeOccupe` (toute l'entreprise) : le rang 2 serait informé ou
  // retenu à tort pour un autre établissement.
  const delegue = (db.priseEnChargeSociete ??
    (prismaGlobal as unknown as Db).priseEnChargeSociete ??
    null) as DelegueSociete | null;
  if (!delegue) return false;
  try {
    const prises = await delegue.findMany({
      where: {
        siren: l.siren,
        ...(l.siret === null ? {} : { OR: [{ siret: l.siret }, { siret: null }] }),
        enregistreeAt: { gte: dernier },
      },
      select: { id: true },
      take: 1,
    });
    return prises.length > 0;
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
}
