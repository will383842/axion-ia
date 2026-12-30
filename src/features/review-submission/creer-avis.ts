// Cœur commun du dépôt d'un avis client (chantier « Avis », L4).
// Deux portes, un seul chemin d'écriture : le dépôt spontané (`actions.ts`) et l'arrivée par
// lien à jeton (`depot-invitation.ts`). Ce module ne porte PAS de directive "use server" : ce
// n'est pas un point d'entrée, c'est un outil des deux actions.
//
// ⚠️ MODÉRATION : l'avis est créé en `pending` ; rien n'est publié sans Will.

import { randomUUID } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { marquerSource, NOTE_PHOTO_ECARTEE } from "@/lib/antispam-formulaires";
import { alerteNonVerifiee } from "@/server/antispam/alerte";
import { syncReviewToCrm } from "@/server/crm-sync";
import { notify } from "@/server/notifications";
import { enqueueEmail } from "@/server/queue/queues";
import { adminPath } from "@/lib/admin-path";
import { deleteCv, storeCv } from "@/server/careers/cv-storage";
import { isClientSectorSlug, clientSectorLabel } from "@/content/sectors";
import { getOffre } from "@/lib/reviews/offres";
import { buildReviewSlugBase, buildReviewSlug, slugifyToken } from "@/lib/reviews/slug";
import { deriveLastInitial, premierDuMois } from "@/lib/schemas/review-submission-schema";
import type { ReviewInvitationInput } from "@/lib/schemas/review-submission-schema";
import { lireLienGoogle } from "@/server/reviews/lien-google";
import type { Prisma } from "../../../prisma/generated/client";
import { InvitationDejaUtilisee, validatePhoto, violationUnique } from "./outils-depot";

export {
  PHOTO_MAX_BYTES,
  validatePhoto,
  violationUnique,
  InvitationDejaUtilisee,
} from "./outils-depot";

/** Nouvelle version du texte de consentement (L4) : prestation vécue, aucune contrepartie. */
export const CONSENT_VERSION = "reviews-v2-2026-12-05";
export type DonneesAvis = ReviewInvitationInput;

export interface CreerAvisArgs {
  d: DonneesAvis;
  /** Adresse en clair : sert au CRM et au remerciement. Jamais publiée. */
  email: string;
  /** Adresse chiffrée à stocker (celle de l'invitation, ou celle qui vient d'être chiffrée). */
  emailChiffre: string;
  locale: "fr" | "en";
  ipHash: string | null;
  photo: File | null;
  /** Présent : l'avis vient d'un lien à jeton (vérifié, `utilisee_at` posé dans la même transaction). */
  invitation?: { id: string };
  /** Dépôt spontané dont la vérification anti-spam n'a pas abouti. */
  nonVerifie?: boolean;
  photoEcartee?: boolean;
}

export type ResultatCreation =
  | { ok: true; reviewId: string; lienGoogle: string | null }
  | { ok: false; code: "photo" | "utilisee" | "erreur"; error: string };

/** Fabrique l'avis (statut `pending`) puis les effets de bord : CRM, Telegram, remerciement. */
export async function creerAvisClient(a: CreerAvisArgs): Promise<ResultatCreation> {
  const { d } = a;
  const lastInitial = deriveLastInitial(d.lastName);
  const offre = getOffre(d.offre);

  // Secteur client (slug canonique si reconnu, sinon libre)
  let clientSector: string | null = null;
  if (d.clientSector) {
    clientSector = isClientSectorSlug(d.clientSector)
      ? d.clientSector
      : d.clientSector.trim().slice(0, 80);
  }

  // Ville : rattachement best-effort (facettes géographiques)
  let citySlug: string | null = null;
  let cityName: string | null = null;
  let departmentCode: string | null = null;
  let regionSlug: string | null = null;
  if (d.city) {
    const token = slugifyToken(d.city);
    const match = await prisma.city.findFirst({
      where: { OR: [{ slug: token }, { name: { equals: d.city.trim(), mode: "insensitive" } }] },
      select: { slug: true, name: true, departmentCode: true, regionSlug: true },
    });
    if (match) {
      citySlug = match.slug;
      cityName = match.name;
      departmentCode = match.departmentCode;
      regionSlug = match.regionSlug;
    } else {
      cityName = d.city.trim().slice(0, 120);
    }
  }

  // Photo facultative : stockée en PRIVÉ ; les variantes publiques naissent à la validation.
  let photoStoragePath: string | null = null;
  let avisId: string | null = null;
  let photoKind: string | null = null;
  if (a.photo && a.photo.size > 0) {
    const pbuf = Buffer.from(await a.photo.arrayBuffer());
    const erreurPhoto = validatePhoto(a.photo, pbuf);
    if (erreurPhoto) return { ok: false, code: "photo", error: erreurPhoto };
    photoStoragePath = await storeCv(pbuf, a.photo.name, "photo d'avis client", () =>
      avisId ? { type: "customer_review", id: avisId } : null,
    );
    photoKind = d.photoKind;
  }

  // Le nom de l'entreprise n'est gardé sur l'avis (donc montrable) qu'avec l'accord de l'auteur.
  // Il part quand même au CRM : c'est la fiche du client, pas l'avis.
  const entrepriseMontree = d.entrepriseAffichee ? (d.companyName ?? null) : null;

  const slugBase = buildReviewSlugBase({
    firstName: d.firstName,
    lastInitial,
    company: entrepriseMontree,
    sector: clientSector ? clientSectorLabel(clientSector) : null,
    city: cityName,
  });

  const baseData: Omit<Prisma.CustomerReviewCreateInput, "slug"> = {
    authorFirstName: d.firstName,
    authorLastInitial: lastInitial,
    companyName: entrepriseMontree,
    entrepriseAffichee: d.entrepriseAffichee,
    clientSector,
    citySlug,
    cityName,
    departmentCode,
    regionSlug,
    offre: d.offre,
    // Compatibilité de l'ancienne app : `service_line` reste écrit quand une valeur correspond.
    serviceLine: offre?.serviceSector ?? null,
    dateExperience: premierDuMois(d.experienceAnnee, d.experienceMois),
    authorRole: d.authorRole ?? null,
    companySize: d.companySize ?? null,
    rating: d.rating,
    title: d.title ?? null,
    comment: d.comment,
    photoKind,
    photoStoragePath,
    contactEmailEnc: a.emailChiffre,
    ipHash: a.ipHash,
    consentVersion: CONSENT_VERSION,
    source: marquerSource("form", !a.nonVerifie),
    ...(a.photoEcartee ? { moderationNotes: NOTE_PHOTO_ECARTEE } : {}),
    origine: a.invitation ? "invitation" : "spontane",
    ...(a.invitation ? { isVerified: true, invitation: { connect: { id: a.invitation.id } } } : {}),
  };

  // Photo déjà stockée mais aucun avis créé : on la retire (sinon orpheline, sans ligne qui la rattache).
  let avisCree = false;
  const retirerPhoto = async () => {
    if (photoStoragePath && !avisCree) await deleteCv(photoStoragePath).catch(() => undefined);
  };

  try {
    let review: { id: string } | null = null;
    for (let tentative = 0; tentative < 5; tentative++) {
      const slug = buildReviewSlug(slugBase, randomUUID().slice(0, 6));
      try {
        review = a.invitation
          ? await creerAvecInvitation(a.invitation.id, { ...baseData, slug })
          : await prisma.customerReview.create({
              data: { ...baseData, slug },
              select: { id: true },
            });
        break;
      } catch (e) {
        if (e instanceof InvitationDejaUtilisee || violationUnique(e, "invitation_id")) {
          await retirerPhoto();
          return { ok: false, code: "utilisee", error: "Vous avez déjà donné votre avis." };
        }
        if (violationUnique(e) && tentative < 4) continue; // collision de slug
        throw e;
      }
    }
    if (!review) {
      await retirerPhoto();
      return { ok: false, code: "erreur", error: "Une erreur est survenue. Réessayez." };
    }
    avisCree = true;
    avisId = review.id;

    // Synchro CRM : le CONTENU de l'avis reste sur le site ; le CRM ne reçoit que la fiche.
    await syncReviewToCrm({
      subjectRef: `site:customer_review:${review.id}`,
      person: { email: a.email, firstName: d.firstName, lastName: d.lastName ?? null },
      ...(d.companyName ? { company: { name: d.companyName } } : {}),
      consent: { version: CONSENT_VERSION, textRef: "review-form" },
      payload: { rating: d.rating, ...(a.nonVerifie ? { antispamNonVerifie: true } : {}) },
    });

    const alerte = a.nonVerifie
      ? await alerteNonVerifiee("avis")
      : { alerter: true, autresEnAttente: false };
    const annonce: Parameters<typeof notify>[0] = {
      category: "REVIEW_SUBMITTED",
      payload: {
        reviewId: review.id,
        authorName: `${d.firstName} ${lastInitial}`.trim(),
        rating: d.rating,
        ...(d.companyName ? { companyName: d.companyName } : {}),
        ...(clientSector ? { clientSector: clientSectorLabel(clientSector) } : {}),
        ...(cityName ? { city: cityName } : {}),
        ...(offre ? { serviceLine: offre.libelle } : {}),
        hasPhoto: Boolean(photoStoragePath),
        excerpt: d.comment.slice(0, 160),
        locale: a.locale,
        ...(a.nonVerifie ? { antispamNonVerifie: true as const } : {}),
        ...(alerte.autresEnAttente ? { autresEnAttente: true as const } : {}),
      },
      dedupKey: review.id,
    };
    if (alerte.alerter) await notify(annonce);

    // Remerciement : l'avis est DÉJÀ enregistré. Un échec d'envoi ne remonte jamais comme
    // « erreur » (la personne réessaierait et créerait un doublon) : on trace et on répond ok.
    // Non vérifié : l'adresse saisie peut être celle d'un tiers, aucun e-mail automatique.
    try {
      if (!a.nonVerifie) {
        await enqueueEmail("avis-recu", a.email, a.locale, {
          contactName: `${d.firstName} ${lastInitial}`.trim(),
        });
      }
    } catch (emailErr) {
      Sentry.captureException(emailErr, {
        tags: { action: "creerAvisClient", step: "avis-recu-enqueue", locale: a.locale },
      });
    }

    revalidatePath(adminPath("fr", "avis"));
    return { ok: true, reviewId: review.id, lienGoogle: await lireLienGoogle() };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "creerAvisClient", locale: a.locale } });
    await retirerPhoto();
    return { ok: false, code: "erreur", error: "Une erreur est survenue. Réessayez." };
  }
}

/** Consomme l'invitation ET crée l'avis dans la même transaction : tout ou rien. */
async function creerAvecInvitation(
  invitationId: string,
  data: Prisma.CustomerReviewCreateInput,
): Promise<{ id: string }> {
  return prisma.$transaction(async (tx) => {
    const maintenant = new Date();
    const pris = await tx.reviewInvitation.updateMany({
      where: { id: invitationId, utiliseeAt: null, revoqueeAt: null, expireAt: { gt: maintenant } },
      data: { utiliseeAt: maintenant },
    });
    if (pris.count === 0) throw new InvitationDejaUtilisee();
    return tx.customerReview.create({ data, select: { id: true } });
  });
}
