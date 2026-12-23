"use server";

/**
 * Écran « À valider » — décision sur la PHOTO d'une page d'apporteur (lot 39, PR 6).
 *
 * Deux décisions, séparées de la validation de la fiche : « Photo validée » et « Photo à refaire ». La publication
 * d'une fiche liée à un apporteur est refusée tant que la photo n'est pas validée (voir `publierCollaborateur`).
 *
 * Règles communes : rôle administrateur revérifié AVANT toute lecture de la base ; identifiant UUID ; seule une
 * fiche liée à un apporteur, avec une vraie photo, passe par ici ; chaque décision écrit une ligne de
 * `TeamMemberEvent` SANS donnée personnelle (ni nom, ni adresse, ni texte libre : le motif est un identifiant fermé).
 */
import { revalidatePath } from "next/cache";

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { idSchema } from "@/lib/equipe/console/schemas";
import { exigerAdministrateur, type AdministrateurEquipe } from "@/server/equipe-garde";
import { envoyerPhotoARefaire } from "@/features/apporteurs-reseau/envois";
import { delaiJusquaDemain9h, emailDejaEnfileAujourdhui } from "@/server/equipe/courriel-meme-jour";
import { marquerPhotoARefaire } from "@/server/equipe/photo-a-refaire";
import {
  estMotifRefusPhoto,
  texteMotifRefusPhoto,
} from "@/features/apporteurs-reseau/page-equipe-regles";

import type { ResultatAction } from "./collaborateurs";

const ERREUR_ACCES = "Accès réservé aux administrateurs.";

async function adminOuRefus(): Promise<AdministrateurEquipe | null> {
  try {
    return await exigerAdministrateur();
  } catch {
    return null;
  }
}

type Charge =
  | { ok: false; erreur: string }
  | {
      ok: true;
      admin: AdministrateurEquipe;
      id: string;
      m: NonNullable<Awaited<ReturnType<typeof lireFiche>>>;
    };

function lireFiche(id: string) {
  return prisma.teamMember.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      status: true,
      firstName: true,
      photoKind: true,
      photoUrl256: true,
      photoEtat: true,
      apporteurReseauId: true,
      erasureRequestedAt: true,
    },
  });
}

async function preparer(id: unknown): Promise<Charge> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const idOk = idSchema.safeParse(id);
  if (!idOk.success) return { ok: false, erreur: "Identifiant invalide." };
  const m = await lireFiche(idOk.data);
  if (!m) return { ok: false, erreur: "Fiche introuvable." };
  if (m.erasureRequestedAt) {
    return { ok: false, erreur: "Une demande d'effacement est en cours : fiche verrouillée." };
  }
  if (!m.apporteurReseauId) {
    return { ok: false, erreur: "Cette fiche n'est pas liée à un apporteur." };
  }
  if (m.photoKind !== "reelle" || !m.photoUrl256) {
    return { ok: false, erreur: "Cette fiche n'a pas de photo à juger." };
  }
  return { ok: true, admin, id: idOk.data, m };
}

function revalider(slug: string): void {
  try {
    revalidatePath(`/fr/equipe/${slug}`);
    revalidatePath("/fr/equipe");
  } catch {
    /* hors contexte Next (tests) : la revalidation est un confort */
  }
}

/** « Photo validée » : la photo ACTUELLE peut s'afficher, et la fiche peut être publiée. */
export async function validerPhoto(id: unknown): Promise<ResultatAction> {
  const p = await preparer(id);
  if (!p.ok) return p;
  const maintenant = new Date();
  const ok = await prisma.$transaction(async (tx) => {
    const r = await tx.teamMember.updateMany({
      where: {
        id: p.id,
        photoKind: "reelle",
        photoUrl256: p.m.photoUrl256,
        erasureRequestedAt: null,
      },
      data: {
        photoEtat: "validee",
        photoValideeAt: maintenant,
        photoValideeParAdminId: p.admin.userId,
        photoRefusMotif: null,
      },
    });
    if (r.count !== 1) return false;
    await tx.teamMemberEvent.create({
      data: { memberId: p.id, action: "photo_validee", actor: p.admin.userId },
    });
    return true;
  });
  if (!ok) return { ok: false, erreur: "La photo a changé entre-temps, rechargez la page." };
  // Une fiche déjà publiée montre sa photo dès la validation.
  if (p.m.status === "publie") revalider(p.m.slug);
  return { ok: true };
}

export type IssueEnvoiPhoto = "envoye" | "non-envoye" | "demain";

/**
 * « Photo à refaire » : motif fermé, photo gardée en privé (fichiers et consentement intacts, la fiche est gardée), e-mail à l'apporteur avec le motif.
 * L'e-mail partant par `envois.ts`, il est journalisé (`EmailLog`) et apparaît dans l'historique de la fiche
 * apporteur. Un échec d'envoi ne défait pas la décision : il est rapporté à l'écran.
 */
export async function photoARefaire(
  id: unknown,
  motif: unknown,
): Promise<ResultatAction<{ courriel: IssueEnvoiPhoto }>> {
  const p = await preparer(id);
  if (!p.ok) return p;
  if (!estMotifRefusPhoto(motif))
    return { ok: false, erreur: "Choisissez un motif dans la liste." };
  const apporteurId = p.m.apporteurReseauId as string;

  if (p.m.status === "publie") {
    return {
      ok: false,
      erreur:
        "Cette fiche est publiée : dépubliez-la avant de demander une nouvelle photo, sinon le public verrait une fiche sans photo validée.",
    };
  }

  // Une seule transaction, ni fichier ni consentement touchés : l'original privé et `photoConsentAt` restent.
  const refuseLe = new Date();
  const ok = await marquerPhotoARefaire(
    { id: p.id, photoUrl256: p.m.photoUrl256 },
    motif,
    p.admin.userId,
  );
  if (!ok) return { ok: false, erreur: "La photo a changé entre-temps, rechargez la page." };
  revalider(p.m.slug);

  let courriel: IssueEnvoiPhoto = "non-envoye";
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { email: true },
    });
    const adresse = a ? (decryptPii(a.email)?.trim() ?? "") : "";
    if (adresse) {
      // Un seul e-mail par jour : « précisions » (#4) déjà parti aujourd'hui → celui-ci part demain à 9 h.
      const demain = await emailDejaEnfileAujourdhui(apporteurId, "apporteur-page-precisions");
      const r = await envoyerPhotoARefaire({
        apporteurId,
        destinataire: adresse,
        prenom: p.m.firstName,
        motif: texteMotifRefusPhoto(motif),
        refuseLe,
        ...(demain ? { delaiMs: delaiJusquaDemain9h() } : {}),
      });
      courriel = r === "envoye" ? (demain ? "demain" : "envoye") : "non-envoye";
    }
  } catch {
    courriel = "non-envoye";
  }
  return { ok: true, courriel };
}
