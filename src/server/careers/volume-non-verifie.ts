// Les fichiers reçus SANS vérification anti-spam s'écrivent sur le disque du serveur : leur volume
// est suivi, signalé, puis borné. Au-delà d'un seuil, la candidature est enregistrée SANS le fichier
// (jamais refusée). Deux seuils : le volume gardé, sur les dossiers où personne n'a encore agi, et
// le volume reçu dans l'heure.

import "server-only";

import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { attenteBornee, checkRateLimit } from "@/lib/rate-limit";
import { notify } from "@/server/notifications";
import { dossiersNonVerifies } from "@/lib/careers/antispam-non-verifie";

export const PLAFOND_OCTETS_NON_VERIFIES = 2 * 1024 ** 3;
export const SEUIL_ALERTE_OCTETS = PLAFOND_OCTETS_NON_VERIFIES / 4;
/** Frein aux rafales, tous réseaux confondus : la somme lue en base ne voit pas les envois en cours. */
export const OCTETS_AVEC_FICHIER_PAR_HEURE = 200 * 1024 ** 2;

const cleDeLHeure = () => `job-application:octets-antispam:${Math.floor(Date.now() / 3_600_000)}`;

/** Ajoute (ou rend, si négatif) des octets au compte de l'heure. Panne : `null`, signalée. */
async function compterDansLHeure(octets: number): Promise<number | null> {
  try {
    const cle = cleDeLHeure();
    const pipe = redis.pipeline();
    pipe.incrby(cle, octets);
    pipe.expire(cle, 3600);
    const reponses = await attenteBornee(pipe.exec());
    const [erreur, total] = reponses?.[0] ?? [null, null];
    if (erreur) throw erreur;
    return typeof total === "number" ? total : null;
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "compterDansLHeure" } });
    return null;
  }
}

/**
 * Peut-on écrire ces fichiers ? La taille d'une photo n'est pas en base : chacune compte pour le
 * maximum admis. Base ou Redis muets : oui sur ce seuil-là, on ne pénalise pas la personne.
 */
export async function placePourFichiersNonVerifies(
  octets: number,
  photoMax: number,
): Promise<boolean> {
  let total = octets;
  try {
    const where = dossiersNonVerifies();
    const [cv, photos] = await Promise.all([
      prisma.jobApplication.aggregate({ where, _sum: { cvSizeBytes: true } }),
      prisma.jobApplication.count({ where: { ...where, photoStoragePath: { not: null } } }),
    ]);
    total += (cv._sum.cvSizeBytes ?? 0) + photos * photoMax;
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "placePourFichiersNonVerifies" } });
  }
  if (total > PLAFOND_OCTETS_NON_VERIFIES) {
    await alerter("plein", total);
    return false;
  }
  const heure = await compterDansLHeure(octets);
  if (heure !== null && heure > OCTETS_AVEC_FICHIER_PAR_HEURE) {
    // Un fichier refusé n'occupe pas la place des suivants.
    await compterDansLHeure(-octets);
    await alerter("frein", total);
    return false;
  }
  if (total >= SEUIL_ALERTE_OCTETS) await alerter("en-hausse", total);
  return true;
}

/** Une alerte par jour et par état. */
async function alerter(etat: "en-hausse" | "plein" | "frein", total: number): Promise<void> {
  try {
    const quota = await checkRateLimit(`job-application:volume-antispam:${etat}`, {
      limit: 1,
      windowSec: 86_400,
    });
    if (!quota.allowed) return;
    const mo = Math.round(total / 1024 ** 2);
    const enAttente = `⚠️ Candidatures sans vérification anti-spam : environ ${mo} Mo de fichiers en attente`;
    const aFaire =
      " À faire : relire ces dossiers en console (une note libère la place) ou effacer les envois de robots.";
    const texte = {
      "en-hausse": `${enAttente}.${aFaire}`,
      plein: `${enAttente} — seuil atteint : les nouvelles candidatures non vérifiées sont enregistrées SANS fichier.${aFaire}`,
      frein:
        "⚠️ Candidatures sans vérification anti-spam : rafale de fichiers (200 Mo dans l'heure). Les suivantes sont enregistrées SANS fichier jusqu'à l'heure suivante. Le disque n'est pas plein ; à surveiller en console.",
    }[etat];
    await notify({
      category: "MONITORING_ALERT",
      severity: "warn",
      payload: {
        kind: "candidatures-fichiers-non-verifies",
        details: { legacyBody: texte },
      },
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "alerterVolumeNonVerifie" } });
  }
}
