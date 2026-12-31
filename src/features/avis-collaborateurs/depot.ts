// Dépôt d'un avis COLLABORATEUR par lien à jeton (L5). Fonction serveur ; le point d'entrée
// "use server" est `actions.ts`.
//
// Règles :
//   - uniquement sur invitation (aucun dépôt spontané) ;
//   - écrit dans `collaborator_reviews` SEULEMENT : jamais `customer_reviews`, jamais le CRM ;
//   - prénom, rôle, mois de contresignature et e-mail viennent de l'invitation ;
//   - `utilisee_at` posé dans la MÊME transaction que la création (un seul avis par jeton) ;
//   - M21 : le collaborateur doit toujours être sous contrat contresigné ;
//   - l'avis reste en `pending` : la publication est validée par Will.

import { randomUUID } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { LIMITE_DEPOT_PAR_IP, LIMITE_DEPOT_PAR_JETON } from "@/lib/reviews/config";
import { decryptPii } from "@/lib/pii-crypto";
import { lireLeurre } from "@/lib/security/nom-du-leurre";
import { MESSAGE_NON_GARDE, retenirEnvoiPiege } from "@/server/securite/envois-pieges";
import { deleteCv, storeCv } from "@/server/careers/cv-storage";
import { notify } from "@/server/notifications";
import { adminPath } from "@/lib/admin-path";
import { estRoleCollaborateur } from "@/lib/reviews/roles";
import { buildReviewSlug, slugifyToken } from "@/lib/reviews/slug";
import { avisCollaborateurSchema } from "@/lib/schemas/avis-collaborateur-schema";
import { deriveLastInitial } from "@/lib/schemas/review-submission-schema";
import { lireInvitation, type EtatInvitation } from "@/server/reviews/invitation-lecture";
import {
  InvitationDejaUtilisee,
  PHOTO_MAX_BYTES,
  safeHashIp,
  validatePhoto,
  violationUnique,
} from "@/features/review-submission/outils-depot";
import type { Prisma } from "../../../prisma/generated/client";

/** Version du texte de consentement des collaborateurs. */
export const CONSENT_VERSION_COLLABORATEUR = "collaborateurs-v1-2026-12-05";

/** `entite_type` d'une invitation posée à la contresignature d'un apporteur du réseau. */
export const ENTITE_APPORTEUR = "apporteur_reseau";

export type CodeRefusCollaborateur =
  EtatInvitation | "champs" | "consentement" | "photo" | "trop-de-tentatives" | "erreur";

export type ResultatDepotCollaborateur =
  { ok: true; reviewId: string } | { ok: false; code: CodeRefusCollaborateur; message: string };

const refus = (code: CodeRefusCollaborateur, message: string): ResultatDepotCollaborateur => ({
  ok: false,
  code,
  message,
});

/** Le collaborateur est-il toujours sous contrat contresigné ? (ni résilié, ni refusé) */
async function toujoursSousContrat(entiteType: string | null, entiteId: string | null) {
  if (entiteType !== ENTITE_APPORTEUR || !entiteId) return true;
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: entiteId },
    select: { statut: true },
  });
  return a?.statut === "signe";
}

export async function deposerAvisCollaborateur(
  formData: FormData,
): Promise<ResultatDepotCollaborateur> {
  const id = String(formData.get("invitationId") ?? "");
  const jeton = String(formData.get("jeton") ?? "");

  // 1. Le lien est-il bon ? (jeton d'un client refusé ici)
  const lecture = await lireInvitation(id, jeton, "collaborateur");
  if (!lecture.ok) return refus(lecture.etat, "Ce lien n'est plus utilisable.");
  const inv = lecture.invitation;
  if (!estRoleCollaborateur(inv.role)) return refus("invalide", "Ce lien n'est pas valable.");

  // 2. Leurre : robot → succès silencieux, rien n'est consommé.
  const leurre = lireLeurre(formData);
  if (leurre) {
    // Gardé et marqué « à vérifier », jamais jeté.
    const retenu = await retenirEnvoiPiege("avis", leurre, formData);
    if (!retenu) return refus("erreur", MESSAGE_NON_GARDE);
    if (retenu.fichiersNonGardes)
      return refus("photo", "La photo n'a pas pu être enregistrée. Envoyez l'avis sans elle.");
    return { ok: true, reviewId: "" };
  }

  // 3. Débit : 5 envois / h par jeton, 10 / h par IP (M17).
  const ip = await getClientIp();
  const [parJeton, parIp] = await Promise.all([
    checkRateLimit(`avis-collab:${inv.id}`, LIMITE_DEPOT_PAR_JETON),
    checkRateLimit(`avis-collab-ip:${ip}`, LIMITE_DEPOT_PAR_IP),
  ]);
  if (!parJeton.allowed || !parIp.allowed) {
    return refus("trop-de-tentatives", "Trop de tentatives. Réessayez dans une heure.");
  }

  // 4. Consentement, puis validation.
  const consent = formData.get("consent") === "on" || formData.get("consent") === "true";
  if (!consent) return refus("consentement", "Merci de cocher la case de consentement.");
  const parsed = avisCollaborateurSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    rating: formData.get("rating"),
    title: formData.get("title"),
    comment: formData.get("comment"),
    city: formData.get("city"),
  });
  const prenom = (inv.prenomEnc ? decryptPii(inv.prenomEnc) : null) ?? parsed.data?.firstName;
  if (!parsed.success || !prenom) {
    return refus(
      "champs",
      "Certains champs sont à corriger. Votre avis doit faire au moins 60 caractères.",
    );
  }
  const d = parsed.data;

  // 5. M21 : toujours sous contrat contresigné ?
  if (!(await toujoursSousContrat(inv.entiteType, inv.entiteId))) {
    return refus("revoquee", "Cette demande d'avis n'est plus d'actualité.");
  }

  // 6. Photo facultative : stockée en privé, l'adresse publique naît à la validation.
  let photoStoragePath: string | null = null;
  let avisId: string | null = null;
  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > PHOTO_MAX_BYTES)
      return refus("photo", "La photo est trop lourde (5 Mo au plus).");
    const buf = Buffer.from(await photo.arrayBuffer());
    const erreur = validatePhoto(photo, buf);
    if (erreur) return refus("photo", erreur);
    photoStoragePath = await storeCv(buf, photo.name, "photo d'avis collaborateur", () =>
      avisId ? { type: "collaborator_review", id: avisId } : null,
    );
  }

  // 7. Écriture : invitation consommée + avis créé, dans une seule transaction.
  const initiale = deriveLastInitial(d.lastName);
  const base = `collaborateur-${slugifyToken(prenom)}-${slugifyToken(initiale)}`;
  const data: Omit<Prisma.CollaboratorReviewCreateInput, "slug"> = {
    auteurPrenom: prenom,
    auteurInitiale: initiale,
    role: inv.role,
    villeNom: d.city ?? null,
    collaborateurDepuis: inv.dateExperience ?? null,
    note: d.rating,
    titre: d.title ?? null,
    commentaire: d.comment,
    photoStoragePath,
    contactEmailEnc: inv.emailEnc,
    consentVersion: CONSENT_VERSION_COLLABORATEUR,
    ipHash: safeHashIp(ip),
    entiteType: inv.entiteType,
    entiteId: inv.entiteId,
    invitation: { connect: { id: inv.id } },
  };

  // Photo déjà stockée mais aucun avis créé : on la retire (sinon orpheline, sans ligne qui la rattache).
  let avisCree = false;
  const retirerPhoto = async () => {
    if (photoStoragePath && !avisCree) await deleteCv(photoStoragePath).catch(() => undefined);
  };

  try {
    let creee: { id: string } | null = null;
    for (let tentative = 0; tentative < 5; tentative++) {
      const slug = buildReviewSlug(base, randomUUID().slice(0, 6));
      try {
        creee = await prisma.$transaction(async (tx) => {
          const maintenant = new Date();
          const pris = await tx.reviewInvitation.updateMany({
            where: { id: inv.id, utiliseeAt: null, revoqueeAt: null, expireAt: { gt: maintenant } },
            data: { utiliseeAt: maintenant },
          });
          if (pris.count === 0) throw new InvitationDejaUtilisee();
          return tx.collaboratorReview.create({ data: { ...data, slug }, select: { id: true } });
        });
        break;
      } catch (e) {
        if (e instanceof InvitationDejaUtilisee || violationUnique(e, "invitation_id")) {
          await retirerPhoto();
          return refus("utilisee", "Vous avez déjà donné votre avis.");
        }
        if (violationUnique(e) && tentative < 4) continue; // collision de slug
        throw e;
      }
    }
    if (!creee) {
      await retirerPhoto();
      return refus("erreur", "Une erreur est survenue. Réessayez.");
    }
    avisCree = true;
    avisId = creee.id;

    // Alerte (M11) : prénom + initiale seulement, aucune donnée de contact.
    try {
      await notify({
        category: "COLLABORATOR_REVIEW_SUBMITTED",
        payload: {
          reviewId: creee.id,
          authorName: `${prenom} ${initiale}`.trim(),
          rating: d.rating,
          hasPhoto: Boolean(photoStoragePath),
          excerpt: d.comment.slice(0, 160),
        },
        dedupKey: creee.id,
      });
    } catch (e) {
      Sentry.captureException(e, { tags: { action: "deposerAvisCollaborateur", step: "notify" } });
    }

    revalidatePath(adminPath("fr", "avis/collaborateurs"));
    return { ok: true, reviewId: creee.id };
  } catch (e) {
    Sentry.captureException(e, { tags: { action: "deposerAvisCollaborateur" } });
    await retirerPhoto();
    return refus("erreur", "Une erreur est survenue. Réessayez.");
  }
}
