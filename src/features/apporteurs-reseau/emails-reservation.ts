/**
 * Réseau d'apporteurs — les trois e-mails de RÉSERVATION adressés à l'apporteur (lot 2 de la déclaration) :
 *   1. accusé de déclaration : « {Entreprise} vous est réservée jusqu'au {date} » ;
 *   2. point des 10 jours (`apporteur-reservation-j10`), une seule fois, sans rendez-vous réservé ;
 *   3. fin de réservation : « la réservation est terminée. Ce n'est jamais un manquement. »
 *
 * Derrière `APPORTEURS_DECLARATION_EMAILS_ENABLED` : ABSENT = ÉTEINT, allumé SEULEMENT par la valeur exacte
 * « true », relu à chaque appel (site ET worker). Chaque envoi passe par `envoyer()` : file `emails` du
 * WORKER, verdicts d'envoi relus au départ (opposition, rebond), clé d'idempotence stable (`jobId`) et
 * `dejaEnvoye` pour ne jamais doubler, même sur deux passages.
 *
 * La date vient TOUJOURS de la base (`PresentationReservation.reserveeJusquAt`), jamais recalculée.
 * `gabaritRepli` neutre (`apporteur-lien-espace`) : un worker qui ne connaît pas encore le gabarit
 * rend le lien de l'espace ; la charge porte donc `lien` = `urlDossier(id, versionLien)` (AGENTS.md, lot S3).
 * Ne LÈVE jamais vers son appelant : une déclaration ou une échéance déjà écrite ne se défait pas.
 */

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { dejaEnvoye } from "./commissions";
import { estDossierEssai } from "./dossier-essai";
import { envoyer } from "./envois";
import { urlDossier } from "./jeton";
import { signalerErreurReseau } from "./signaler";

export type GabaritReservation =
  "apporteur-declaration-accuse" | "apporteur-reservation-j10" | "apporteur-reservation-terminee";

export const emailsReservationActifs = (): boolean =>
  process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED === "true";

/** Le point « 10 jours » part le jour où le terme passe à 10 jours ; rattrapage de 2 jours au plus (passage manqué). */
export const POINT_DIX_JOURS = 10;
/** Rattrapage des deux e-mails à date : 2 jours au plus, jamais davantage (aucun envoi « en retard » à l'allumage). */
export const RATTRAPAGE_EMAIL_JOURS = 2;
const JOUR_MS = 86_400_000;

/** Clés d'idempotence : une par présentation (le terme s'y ajoute pour le point des 10 jours). */
export const jobIdAccuseDeclaration = (presentationId: string): string =>
  `apporteur-declaration-accuse-${presentationId}`;
export const jobIdReservationJ10 = (presentationId: string, terme: Date): string =>
  `apporteur-reservation-j10-${presentationId}-${terme.getTime()}`;
export const jobIdReservationTerminee = (presentationId: string): string =>
  `apporteur-reservation-terminee-${presentationId}`;

/** « 24 janvier 2027 », heure de Paris. */
export function dateEnClairParis(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
}

async function emettre(
  gabarit: GabaritReservation,
  presentationId: string,
  jobId: (terme: Date) => string,
  statutAttendu: "reservee" | "terminee",
  maintenant: Date = new Date(),
): Promise<boolean> {
  if (!emailsReservationActifs()) return false;
  try {
    const p = await prisma.presentationEntreprise.findUnique({
      where: { id: presentationId },
      select: {
        id: true,
        statut: true,
        denomination: true,
        apporteur: {
          select: {
            id: true,
            prenom: true,
            nom: true,
            email: true,
            siren: true,
            versionLien: true,
          },
        },
      },
    });
    if (!p || p.statut !== statutAttendu) return false;
    // Le dossier d'essai de la Société n'est le dossier d'aucun tiers : aucun e-mail de réservation.
    if (estDossierEssai(p.apporteur.siren)) return false;
    // La date LUE en base : sans ligne de réservation, aucune date à annoncer, donc aucun envoi.
    const reservation = await prisma.presentationReservation.findUnique({
      where: { presentationId },
      select: { reserveeJusquAt: true, rendezVousPrisAt: true, echueAt: true },
    });
    if (!reservation) return false;
    // Un rendez-vous pris avant l'échéance peut encore être validé : ni « sans rendez-vous »
    // (point des 10 jours) ni « réservation terminée » ne seraient vrais.
    if (gabarit !== "apporteur-declaration-accuse" && reservation.rendezVousPrisAt) return false;
    const terme = reservation.reserveeJusquAt;
    // D1 : le point des 10 jours ne part que le jour où le terme passe à 10 jours (rattrapage : 2 jours au plus).
    if (gabarit === "apporteur-reservation-j10") {
      const reste = terme.getTime() - maintenant.getTime();
      if (reste > POINT_DIX_JOURS * JOUR_MS) return false;
      if (reste <= (POINT_DIX_JOURS - RATTRAPAGE_EMAIL_JOURS) * JOUR_MS) return false;
    }
    // D2 : la fin n'est jamais envoyée pour une réservation terminée depuis plus de 2 jours (avant l'allumage).
    if (gabarit === "apporteur-reservation-terminee") {
      if (!reservation.echueAt) return false;
      if (maintenant.getTime() - reservation.echueAt.getTime() > RATTRAPAGE_EMAIL_JOURS * JOUR_MS)
        return false;
    }
    const cle = jobId(terme);
    if (await dejaEnvoye(cle)) return false;
    const email = decryptPii(p.apporteur.email) ?? "";
    if (!email) return false;
    const date = dateEnClairParis(terme);
    const r = await envoyer({
      gabarit,
      destinataire: email,
      entityType: "PresentationEntreprise",
      entityId: p.id,
      jobId: cle,
      payload: {
        prenom: decryptPii(p.apporteur.prenom) ?? "",
        entreprise: p.denomination,
        dateFin: date,
        dateTerme: date,
        gabaritRepli: "apporteur-lien-espace",
        // Le repli `apporteur-lien-espace` rend CE lien : sans lui l'e-mail de repli arriverait sans bouton.
        lien: urlDossier(p.apporteur.id, p.apporteur.versionLien) ?? "",
      },
    });
    return r === "envoye" || r === "en-validation";
  } catch (err) {
    // Nom de l'erreur seulement (comme `envoyer()`) : aucun message Prisma ni de déchiffrement vers Sentry.
    signalerErreurReseau(
      `e-mail de réservation ${gabarit}`,
      new Error(err instanceof Error ? err.name : "Erreur"),
    );
    return false;
  }
}

/** 1. L'accusé, juste après l'écriture de la déclaration (la date est relue en base). */
export const envoyerAccuseDeclaration = (presentationId: string): Promise<boolean> =>
  emettre(
    "apporteur-declaration-accuse",
    presentationId,
    () => jobIdAccuseDeclaration(presentationId),
    "reservee",
  );

/** 2. Le point des 10 jours : une fois par présentation et par terme, même sur deux passages. */
export const envoyerRappelDixJours = (
  presentationId: string,
  maintenant: Date = new Date(),
): Promise<boolean> =>
  emettre(
    "apporteur-reservation-j10",
    presentationId,
    (t) => jobIdReservationJ10(presentationId, t),
    "reservee",
    maintenant,
  );

/** 3. La fin de réservation : une fois, après le passage de la présentation à « terminée ». */
export const envoyerFinReservation = (
  presentationId: string,
  maintenant: Date = new Date(),
): Promise<boolean> =>
  emettre(
    "apporteur-reservation-terminee",
    presentationId,
    () => jobIdReservationTerminee(presentationId),
    "terminee",
    maintenant,
  );
