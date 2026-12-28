// Les fichiers reçus SANS vérification anti-spam s'écrivent sur le disque du serveur : leur volume
// est suivi, signalé, puis borné. Au-delà du seuil, la candidature est enregistrée SANS le fichier
// (jamais refusée). Ne compte que les dossiers sur lesquels personne n'a encore agi.

import "server-only";

import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { notify } from "@/server/notifications";
import { dossiersNonVerifies } from "@/lib/careers/antispam-non-verifie";

export const PLAFOND_OCTETS_NON_VERIFIES = 2 * 1024 ** 3;
export const SEUIL_ALERTE_OCTETS = PLAFOND_OCTETS_NON_VERIFIES / 4;
/** Frein aux rafales, tous réseaux confondus : la somme lue en base ne voit pas les envois en cours. */
export const DEPOTS_AVEC_FICHIER_PAR_HEURE = 60;

/**
 * Peut-on écrire ces fichiers ? La taille d'une photo n'est pas en base : chacune compte pour le
 * maximum admis. Base muette : oui, on ne pénalise pas la personne (le frein horaire reste).
 */
export async function placePourFichiersNonVerifies(
  octets: number,
  photoMax: number,
): Promise<boolean> {
  const horaire = await checkRateLimit("job-application:fichiers-antispam", {
    limit: DEPOTS_AVEC_FICHIER_PAR_HEURE,
    windowSec: 3600,
  });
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
  const place = horaire.allowed && total <= PLAFOND_OCTETS_NON_VERIFIES;
  if (!place || total >= SEUIL_ALERTE_OCTETS) await alerter(total, place);
  return place;
}

/** Une alerte par jour et par état. */
async function alerter(total: number, place: boolean): Promise<void> {
  const etat = place ? "en-hausse" : "plein";
  try {
    const quota = await checkRateLimit(`job-application:volume-antispam:${etat}`, {
      limit: 1,
      windowSec: 86_400,
    });
    if (!quota.allowed) return;
    const mo = Math.round(total / 1024 ** 2);
    await notify({
      category: "MONITORING_ALERT",
      severity: "warn",
      payload: {
        kind: "candidatures-fichiers-non-verifies",
        details: {
          legacyBody:
            `⚠️ Candidatures sans vérification anti-spam : environ ${mo} Mo de fichiers en attente` +
            (place
              ? "."
              : " — seuil atteint : les nouvelles candidatures non vérifiées sont enregistrées SANS fichier.") +
            " À faire : relire ces dossiers en console (une note libère la place) ou effacer les envois de robots.",
        },
      },
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "alerterVolumeNonVerifie" } });
  }
}
