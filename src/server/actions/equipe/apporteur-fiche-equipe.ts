"use server";

/**
 * Fiche apporteur de la console : la photo de la page équipe et le lien fiche équipe ↔ dossier.
 *
 * Droits : ceux des actions équipe existantes (`exigerAdministrateur`, revérifié AVANT toute lecture). Aucun rôle
 * de plus. Chaque écriture trace un `TeamMemberEvent` et une ligne `activity_log` SANS donnée personnelle
 * (identifiants seulement). Aucune migration : seules des colonnes déjà là sont écrites.
 */
import { revalidatePath } from "next/cache";

import { estMotifRetraitPhotoConsole } from "@/features/apporteurs-reseau/page-equipe-regles";
import { prisma } from "@/lib/prisma";
import { retirerPhotoParLaConsole } from "@/server/equipe/photo-auto/circuit";
import { idSchema } from "@/lib/equipe/console/schemas";
import { exigerAdministrateur, type AdministrateurEquipe } from "@/server/equipe-garde";

import type { ResultatAction } from "./collaborateurs";

const ERREUR_ACCES = "Accès réservé aux administrateurs.";

async function adminOuRefus(): Promise<AdministrateurEquipe | null> {
  try {
    return await exigerAdministrateur();
  } catch {
    return null;
  }
}

function rafraichir(apporteurId: string, slug: string): void {
  try {
    revalidatePath(`/[locale]/[adminPrefix]/apporteurs/${apporteurId}`, "page");
    revalidatePath(`/fr/equipe/${slug}`);
    revalidatePath("/fr/equipe");
  } catch {
    /* hors contexte Next (tests) : la revalidation est un confort */
  }
}

/**
 * « Retirer cette photo » depuis la fiche (C-04). Même retrait que l'écran « Photos récentes » : il passe par le circuit
 * A0-01 (`retirerPhotoParLaConsole`) — motif obligatoire dans une liste fermée, ligne de photo passée à « retirée »,
 * fichiers mis à l'écart, `activity_log` et historique de la fiche, photo précédente remise s'il y en a une, alerte
 * « Message apporteur ». Elle ne laisse plus une adresse de photo visible : le pointeur est remis aux initiales (ou à
 * la précédente). Jamais de suppression de fiche ni de personne. Droit : administrateur, revérifié AVANT toute lecture.
 */
export async function retirerPhotoApporteurAction(input: {
  apporteurId: unknown;
  motif?: unknown;
}): Promise<ResultatAction> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const id = idSchema.safeParse(input?.apporteurId);
  if (!id.success) return { ok: false, erreur: "Identifiant invalide." };
  if (!estMotifRetraitPhotoConsole(input?.motif))
    return { ok: false, erreur: "Choisissez un motif dans la liste." };
  try {
    const r = await retirerPhotoParLaConsole({
      apporteurId: id.data,
      motif: input.motif,
      adminUserId: admin.userId,
    });
    if (!r.ok) {
      return {
        ok: false,
        erreur:
          r.code === "deja_retiree"
            ? "Cette fiche n'a pas de photo en place à retirer."
            : "Le retrait n'a pas pu être enregistré. Réessayez.",
      };
    }
    try {
      revalidatePath(`/[locale]/(admin)/[adminPrefix]/apporteurs/${id.data}`, "page");
    } catch {
      /* hors contexte Next (tests) */
    }
    return { ok: true };
  } catch {
    return { ok: false, erreur: "Le retrait n'a pas pu être enregistré. Réessayez." };
  }
}

/**
 * Relie une fiche équipe (créée par le questionnaire générique) à un dossier apporteur. Un dossier = une fiche,
 * une fiche = un dossier. À partir de là, la règle des fiches d'apporteur s'applique : la photo ne s'affiche en
 * public qu'une fois validée (une vraie photo repasse donc « à valider »).
 */
export async function relierFicheEquipeAction(input: {
  apporteurId: unknown;
  membreId: unknown;
}): Promise<ResultatAction> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const a = idSchema.safeParse(input?.apporteurId);
  const f = idSchema.safeParse(input?.membreId);
  if (!a.success || !f.success) return { ok: false, erreur: "Identifiant invalide." };
  const apporteurId = a.data;
  try {
    const [m, apporteur, dejaLie] = await Promise.all([
      prisma.teamMember.findUnique({
        where: { id: f.data },
        select: {
          id: true,
          slug: true,
          apporteurReseauId: true,
          photoKind: true,
          photoUrl256: true,
          erasureRequestedAt: true,
        },
      }),
      prisma.apporteurReseau.findUnique({ where: { id: apporteurId }, select: { id: true } }),
      prisma.teamMember.findFirst({
        where: { apporteurReseauId: apporteurId },
        select: { id: true },
      }),
    ]);
    if (!apporteur) return { ok: false, erreur: "Apporteur inconnu." };
    if (!m) return { ok: false, erreur: "Fiche équipe introuvable." };
    if (m.erasureRequestedAt) {
      return { ok: false, erreur: "Une demande d'effacement est en cours : fiche verrouillée." };
    }
    if (m.apporteurReseauId)
      return { ok: false, erreur: "Cette fiche est déjà liée à un dossier." };
    if (dejaLie) return { ok: false, erreur: "Ce dossier a déjà une fiche équipe." };
    const aPhoto = m.photoKind === "reelle" && Boolean(m.photoUrl256);
    const fait = await prisma.$transaction(async (tx) => {
      const r = await tx.teamMember.updateMany({
        where: { id: m.id, apporteurReseauId: null, erasureRequestedAt: null },
        data: {
          apporteurReseauId: apporteurId,
          ...(aPhoto
            ? { photoEtat: "a_valider", photoValideeAt: null, photoValideeParAdminId: null }
            : {}),
        },
      });
      if (r.count !== 1) return false;
      await tx.teamMemberEvent.create({
        data: { memberId: m.id, action: "relie_apporteur", actor: admin.userId },
      });
      await tx.activityLog.create({
        data: {
          adminUserId: admin.userId,
          action: "apporteur_reseau.fiche_equipe_reliee",
          targetType: "apporteur_reseau",
          targetId: apporteurId,
          changes: { membreId: m.id },
        },
      });
      return true;
    });
    if (!fait) return { ok: false, erreur: "La fiche a changé entre-temps, rechargez la page." };
    rafraichir(apporteurId, m.slug);
    return { ok: true };
  } catch {
    return { ok: false, erreur: "Le lien n'a pas pu être enregistré. Réessayez." };
  }
}
