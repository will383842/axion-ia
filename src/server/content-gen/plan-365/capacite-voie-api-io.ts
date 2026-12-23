/**
 * Plan 365 — capacité de la voie API de la chaîne (lecture seule, aucune migration).
 *
 * La voie API n'accepte que `contenusApiParJour` contenus par jour (2 par défaut). Le plan doit
 * borner sa cadence à cette capacité, sinon le surplus part en « chaine_reportee » sans qu'on le voie.
 */

import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { PREFIXE_CLE_PLAN_365, jourParis } from "./plan-365";
import { readContentGenConfigDirect } from "../config-store";
import {
  CLE_REGLAGE_CHAINE,
  FILE_RELECTURE_BORNES,
  contenusApiParJour,
  fileRelectureMax,
  lireReglageChaine,
} from "../chaine/journee";
import { chaineDoitTraiter } from "../chaine/branchement/selection";

/**
 * Capacité du jour de la voie API si la chaîne traite les jobs du plan (interrupteurs
 * d'environnement, tous les rôles de la voie, réglage console allumé), sinon `null` (aucune borne :
 * ces jobs suivent le chemin d'avant). Réglage illisible = chaîne éteinte = `null`.
 */
export async function capaciteVoieApiPlan365(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<number | null> {
  // Un job du plan porte toujours `inputPayload.plan365` : c'est la seule origine testée ici.
  if (!chaineDoitTraiter({ plan365: {} }, env)) return null;
  try {
    const reglage = lireReglageChaine(
      await readContentGenConfigDirect<unknown>(CLE_REGLAGE_CHAINE, null),
    );
    return reglage.actif ? contenusApiParJour(reglage) : null;
  } catch {
    return null;
  }
}

/** Taille réglée de la file de relecture (C31) ; illisible = 10, jamais un blocage. */
export async function fileRelectureMaxReglee(): Promise<number> {
  try {
    return fileRelectureMax(
      lireReglageChaine(await readContentGenConfigDirect<unknown>(CLE_REGLAGE_CHAINE, null)),
    );
  } catch {
    return FILE_RELECTURE_BORNES.defaut;
  }
}

/**
 * Jobs du plan en file que la chaîne a reportés AVANT aujourd'hui : ils se réveillent aujourd'hui
 * (7 h + étalement) et prendront une place du jour. Ceux reportés aujourd'hui (`updatedAt` >= début
 * du jour de Paris) se réveillent demain : ils ne sont pas comptés.
 */
export function compterReportesVoieApiPlan365(debutJour: Date): Promise<number> {
  return prisma.contentGenJob.count({
    where: {
      idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 },
      status: "queued",
      errorMessage: { startsWith: "chaine_reportee" },
      updatedAt: { lt: debutJour },
    },
  });
}

/** Ensemble Redis des jobs du plan repris (réenfilés) le jour de Paris donné. */
export function cleReprisPlan365(jour: string): string {
  return `plan365:repris:${jour}`;
}

const EXPIRATION_REPRIS_SECONDES = 3 * 24 * 3600;

/**
 * Note qu'un job du plan vient d'être repris : il prend sa place au verrou du jour sous son id
 * d'origine, même créé un jour précédent. Une panne Redis ne fait jamais échouer la reprise.
 */
export async function noterJobReprisPlan365(
  idJob: string,
  maintenant: Date = new Date(),
): Promise<void> {
  try {
    const cle = cleReprisPlan365(jourParis(maintenant));
    await redis.sadd(cle, idJob);
    await redis.expire(cle, EXPIRATION_REPRIS_SECONDES);
  } catch {
    // best-effort : au pire le job repris reste compté comme place prise (sous-estimation du plan).
  }
}

/**
 * Places de la voie API déjà prises aujourd'hui HORS jobs du plan : membres de l'ensemble Redis
 * `chaine:api:jour:<jour de Paris>` (même clé que `prendrePlaceDuJour`, execution-io.ts) moins ceux
 * qui sont des jobs du plan CRÉÉS aujourd'hui ou REPRIS aujourd'hui (ensemble `plan365:repris:<jour>`,
 * alimenté par `reprendreJob`). Ceux-là sont déjà comptés par `compterPlanCreesDepuis` et/ou par le
 * compteur de `prendreVerrouJour` : les déduire aussi serait une double déduction (la reprise perdait
 * sa place : verrou_perdu). Un job du plan créé un jour précédent, réveillé après un report et non
 * repris, reste compté comme place prise : il occupe bien une place de la voie API.
 * Lecture échouée → `null` : on ne bloque pas le tick sur une panne Redis (la voie API reporte
 * elle-même le surplus, visible).
 */
export async function placesPrisesHorsPlanAujourdhui(
  debutJour: Date,
  maintenant: Date = new Date(),
): Promise<number | null> {
  try {
    const jour = jourParis(maintenant);
    const membres = await redis.smembers(`chaine:api:jour:${jour}`);
    if (!Array.isArray(membres)) return null;
    if (membres.length === 0) return 0;
    const repris = await redis.smembers(cleReprisPlan365(jour));
    if (!Array.isArray(repris)) return null;
    const duPlan = await prisma.contentGenJob.count({
      where: {
        id: { in: membres },
        idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 },
        OR: [{ createdAt: { gte: debutJour } }, { id: { in: repris } }],
      },
    });
    return Math.max(0, membres.length - duPlan);
  } catch {
    return null;
  }
}
