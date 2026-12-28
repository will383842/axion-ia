// Server Actions admin — file des AVIS COLLABORATEURS (/[adminPrefix]/avis/collaborateurs).
//
// Séparée des avis clients : aucune lecture ni écriture de leur table ici (test statique).
// Cycle : pending → published / hidden / rejected / archived. Toute action de décision est réservée
// au `super_admin` (compléments M10). Transitions atomiques (updateMany sur le statut attendu).
// `premiere_publication_at` n'est posée qu'UNE fois ; `published_at` = dernière mise à jour.
// Aucune suppression ici : un avis publié ne se supprime jamais, il se masque ou s'archive.

"use server";

import { notifierPublicationAvis } from "@/server/reviews/publication";
import { revalidatePath, revalidateTag } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { lireCvVerifie } from "@/server/careers/cv-storage";
import { storeReviewPhotoPublic } from "@/server/reviews/photo-storage";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { estMotifRefus } from "@/lib/reviews/motifs-refus";
import {
  GABARIT_OFFRE_EMPLOI,
  PAGES_AVEC_AVIS_COLLABORATEURS,
  TAG_AVIS_COLLABORATEURS,
} from "@/lib/reviews/collaborateurs-pages";
import type { CustomerReviewStatus, Prisma } from "../../../prisma/generated/client";

/** `photoEcartee` : avis publié sans sa photo, refusée par l'antivirus. */
export type EtatActionAvisCollaborateur =
  { ok: true; photoEcartee?: true } | { ok: false; error: string };

const PHOTO_NON_CONTROLEE =
  "La photo n'a pas pu être contrôlée : rien n'a été publié. Réessayez dans quelques minutes.";

interface SessionAdmin {
  readonly userId: string;
  readonly email: string;
}

/** Garde unique : `super_admin` seulement (publier, refuser, répondre, archiver, masquer). */
/** Lecture : rôles de la console des avis (super_admin, admin, editor). */
async function exigerLecture(): Promise<void> {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  const role = (session.user as { role?: string }).role ?? "reader";
  if (role !== "super_admin" && role !== "admin" && role !== "editor") throw new Error("forbidden");
}

async function exigerSuperAdmin(): Promise<SessionAdmin> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) throw new Error("unauthorized");
  const role = (session.user as { role?: string }).role ?? "reader";
  if (role !== "super_admin") throw new Error("forbidden");
  return { userId: session.user.id, email: session.user.email };
}

function idDe(fd: FormData): string {
  const id = fd.get("id");
  return typeof id === "string" ? id.trim() : "";
}

function revalider(): void {
  revalidateTag(TAG_AVIS_COLLABORATEURS, EXPIRATION_IMMEDIATE);
  for (const p of PAGES_AVEC_AVIS_COLLABORATEURS) revalidatePath(p);
  revalidatePath(GABARIT_OFFRE_EMPLOI, "page");
  revalidatePath(adminPath("fr", "avis/collaborateurs"));
}

async function journaliser(
  s: SessionAdmin,
  action: string,
  id: string,
  changes?: Record<string, unknown>,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: s.userId,
        action,
        targetType: "collaborator_review",
        targetId: id,
        ...(changes ? { changes: changes as Prisma.InputJsonValue } : {}),
      },
    });
  } catch {
    // le journal ne doit jamais faire échouer la modération
  }
}

function refus(err: unknown, nom: string): EtatActionAvisCollaborateur {
  const msg = err instanceof Error ? err.message : "";
  if (msg === "unauthorized" || msg === "forbidden") {
    return { ok: false, error: "Droits insuffisants : réservé au super administrateur." };
  }
  Sentry.captureException(err, { tags: { action: nom } });
  return { ok: false, error: "Erreur : rien n'a été modifié." };
}

async function passerA(
  id: string,
  vers: CustomerReviewStatus,
  s: SessionAdmin,
  data: Prisma.CollaboratorReviewUpdateManyMutationInput = {},
): Promise<boolean> {
  const r = await prisma.collaboratorReview.updateMany({
    where: { id, status: { not: vers } },
    data: { ...data, status: vers, moderePar: s.email, modereAt: new Date() },
  });
  return r.count > 0;
}

export async function publierAvisCollaborateurAction(
  _prev: EtatActionAvisCollaborateur,
  fd: FormData,
): Promise<EtatActionAvisCollaborateur> {
  let s: SessionAdmin;
  try {
    s = await exigerSuperAdmin();
  } catch (e) {
    return refus(e, "publierAvisCollaborateur");
  }
  const id = idDe(fd);
  if (!id) return { ok: false, error: "Identifiant manquant." };
  try {
    const avis = await prisma.collaboratorReview.findUnique({
      where: { id },
      select: {
        id: true,
        auteurPrenom: true,
        auteurInitiale: true,
        photoStoragePath: true,
        photoUrl: true,
        premierePublicationAt: true,
      },
    });
    if (!avis) return { ok: false, error: "Avis introuvable." };

    const maintenant = new Date();
    const data: Prisma.CollaboratorReviewUpdateManyMutationInput = { publishedAt: maintenant };
    let photoEcartee = false;
    if (avis.photoStoragePath && !avis.photoUrl) {
      try {
        const lecture = await lireCvVerifie(
          avis.photoStoragePath,
          "photo d'avis collaborateur, à la publication",
          { dossier: { type: "collaborator_review", id: avis.id } },
        );
        // Sans verdict, rien n'est publié : l'avis partirait sans sa photo, sans que rien ne le dise.
        if (lecture.etat === "muet") return { ok: false, error: PHOTO_NON_CONTROLEE };
        if (lecture.etat === "ok") {
          data.photoUrl = await storeReviewPhotoPublic(lecture.octets, avis.id);
          data.photoAlt = `Photo de ${avis.auteurPrenom} ${avis.auteurInitiale}`.trim();
        } else {
          photoEcartee = true;
        }
      } catch (e) {
        Sentry.captureException(e, { tags: { action: "publierAvisCollaborateur:photo" } });
      }
    }
    if (!(await passerA(id, "published", s, data))) {
      return { ok: false, error: "Transition impossible." };
    }
    // La première date de publication n'est posée qu'une fois, jamais réécrite.
    await prisma.collaboratorReview.updateMany({
      where: { id, premierePublicationAt: null },
      data: { premierePublicationAt: maintenant },
    });
    await journaliser(
      s,
      "collaborator_review.publish",
      id,
      photoEcartee ? { photo: "ecartee" } : undefined,
    );
    // M23 : e-mail à l'auteur, première publication seulement, derrière son interrupteur (éteint).
    await notifierPublicationAvis({
      avisId: id,
      publicCible: "collaborateur",
      premierePublicationAvant: avis.premierePublicationAt ?? null,
    });
    revalider();
    return photoEcartee ? { ok: true, photoEcartee } : { ok: true };
  } catch (e) {
    return refus(e, "publierAvisCollaborateur");
  }
}

export async function masquerAvisCollaborateurAction(
  _prev: EtatActionAvisCollaborateur,
  fd: FormData,
): Promise<EtatActionAvisCollaborateur> {
  return transition(fd, "hidden", "collaborator_review.hide", "masquerAvisCollaborateur");
}

export async function archiverAvisCollaborateurAction(
  _prev: EtatActionAvisCollaborateur,
  fd: FormData,
): Promise<EtatActionAvisCollaborateur> {
  return transition(fd, "archived", "collaborator_review.archive", "archiverAvisCollaborateur");
}

async function transition(
  fd: FormData,
  vers: CustomerReviewStatus,
  action: string,
  nom: string,
): Promise<EtatActionAvisCollaborateur> {
  let s: SessionAdmin;
  try {
    s = await exigerSuperAdmin();
  } catch (e) {
    return refus(e, nom);
  }
  const id = idDe(fd);
  if (!id) return { ok: false, error: "Identifiant manquant." };
  try {
    if (!(await passerA(id, vers, s))) return { ok: false, error: "Transition impossible." };
    await journaliser(s, action, id);
    revalider();
    return { ok: true };
  } catch (e) {
    return refus(e, nom);
  }
}

/** Refuser : le motif (liste fermée) est OBLIGATOIRE. L'e-mail d'information est branché par le lot L8/L11. */
export async function refuserAvisCollaborateurAction(
  _prev: EtatActionAvisCollaborateur,
  fd: FormData,
): Promise<EtatActionAvisCollaborateur> {
  let s: SessionAdmin;
  try {
    s = await exigerSuperAdmin();
  } catch (e) {
    return refus(e, "refuserAvisCollaborateur");
  }
  const id = idDe(fd);
  if (!id) return { ok: false, error: "Identifiant manquant." };
  const motif = fd.get("motif");
  if (!estMotifRefus(motif)) return { ok: false, error: "Choisissez un motif de refus." };
  try {
    if (!(await passerA(id, "rejected", s, { motifRefus: motif }))) {
      return { ok: false, error: "Transition impossible." };
    }
    await journaliser(s, "collaborator_review.reject", id, { motif });
    revalider();
    return { ok: true };
  } catch (e) {
    return refus(e, "refuserAvisCollaborateur");
  }
}

export async function repondreAvisCollaborateurAction(
  _prev: EtatActionAvisCollaborateur,
  fd: FormData,
): Promise<EtatActionAvisCollaborateur> {
  let s: SessionAdmin;
  try {
    s = await exigerSuperAdmin();
  } catch (e) {
    return refus(e, "repondreAvisCollaborateur");
  }
  const id = idDe(fd);
  if (!id) return { ok: false, error: "Identifiant manquant." };
  const texte = (fd.get("reponse") as string | null)?.trim().slice(0, 3000) ?? "";
  try {
    const r = await prisma.collaboratorReview.updateMany({
      where: { id },
      data: texte
        ? { reponse: texte, reponduAt: new Date(), reponduPar: s.email }
        : { reponse: null, reponduAt: null, reponduPar: null },
    });
    if (r.count === 0) return { ok: false, error: "Avis introuvable." };
    await journaliser(s, "collaborator_review.reply", id);
    revalider();
    return { ok: true };
  } catch (e) {
    return refus(e, "repondreAvisCollaborateur");
  }
}

const SELECTION_LISTE = {
  id: true,
  auteurPrenom: true,
  auteurInitiale: true,
  role: true,
  note: true,
  titre: true,
  status: true,
  createdAt: true,
  premierePublicationAt: true,
} as const;

const SELECTION_DETAIL = {
  ...SELECTION_LISTE,
  slug: true,
  villeNom: true,
  collaborateurDepuis: true,
  commentaire: true,
  photoUrl: true,
  photoStoragePath: true,
  reponse: true,
  reponduAt: true,
  reponduPar: true,
  moderePar: true,
  modereAt: true,
  motifRefus: true,
  motifRefusNotifieAt: true,
  publishedAt: true,
  consentVersion: true,
} as const;

/** Lecture de la file (lecture seule : tout rôle administrateur du menu). */
export async function listerAvisCollaborateurs(statut?: string, page = 1) {
  await exigerLecture();
  const where: Prisma.CollaboratorReviewWhereInput =
    statut && ["pending", "published", "hidden", "rejected", "archived"].includes(statut)
      ? { status: statut as CustomerReviewStatus }
      : {};
  const pageSize = 25;
  const [total, items, groupes] = await Promise.all([
    prisma.collaboratorReview.count({ where }),
    prisma.collaboratorReview.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (Math.max(1, page) - 1) * pageSize,
      take: pageSize,
      select: SELECTION_LISTE,
    }),
    prisma.collaboratorReview.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const compteurs: Record<string, number> = {};
  for (const g of groupes) compteurs[g.status] = g._count._all;
  return { total, items, compteurs, pageSize };
}

export async function detailAvisCollaborateur(id: string) {
  await exigerLecture();
  // Jamais `contactEmailEnc` ni `ipHash` à l'écran.
  return prisma.collaboratorReview.findUnique({ where: { id }, select: SELECTION_DETAIL });
}
