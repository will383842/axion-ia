"use server";

/**
 * « Retirer cette photo » depuis la console (DS-25, écran C-08). Acte engageant : `retirer_photo_apporteur` ET droit de
 * voir la photo (`peutVoirPhotoApporteur`), revérifiés ICI, avant toute lecture. Un rôle sans droit est refusé.
 *
 * Retirer = mettre la photo à l'écart (jamais de suppression de fiche ni de personne), initiales à la place, trace dans
 * `activity_log` et dans l'historique de la fiche (faits par le circuit A0-01), photo précédente remise s'il y en a une,
 * alerte « Message apporteur » (faite par le circuit). L'apporteur cible vient de la LIGNE de
 * photo lue en base, jamais du formulaire. Le motif est une liste fermée. Idempotent : retirer une photo déjà retirée
 * ne change rien et le dit. Aucun nom ni e-mail dans les journaux.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { estMotifRetraitPhotoConsole } from "@/features/apporteurs-reseau/page-equipe-regles";
import { idSchema } from "@/lib/equipe/console/schemas";
import { prisma } from "@/lib/prisma";
import { peutEngager, peutVoirPhotoApporteur } from "@/server/auth/habilitations";
import { retirerPhotoParLaConsole } from "@/server/equipe/photo-auto/circuit";

/** Résultats rendus à l'écran (les textes vivent dans `v10/photos/motifs.ts`, qui en garde la liste). */
type CodeRetrait = "ok" | "ok_remise" | "deja" | "refuse" | "motif" | "introuvable" | "echec";

/** Seule adresse de retour admise : l'écran lui-même (jamais une adresse libre : pas de redirection ouverte). */
const RETOUR = /^\/fr\/[A-Za-z0-9_-]{1,64}\/apporteurs\/photos$/;

function versLEcran(retour: unknown, code: CodeRetrait): never {
  const chemin = typeof retour === "string" && RETOUR.test(retour) ? retour : "/";
  redirect(chemin === "/" ? "/" : `${chemin}?retrait=${code}`);
}

export async function retirerPhotoConsoleAction(fd: FormData): Promise<void> {
  const retour = fd.get("retour");
  const session = await auth();
  const userId = session?.user?.id;
  const role = (session?.user as { role?: string } | undefined)?.role;
  // La plus stricte des gardes : celle de l'image (`/api/admin/equipe/photo/[id]`, administrateurs) s'ajoute à celles
  // de l'acte ; un rôle qui verrait l'écran sans voir l'image n'est pas admis.
  if (
    !userId ||
    (role !== "super_admin" && role !== "admin") ||
    !peutVoirPhotoApporteur(role) ||
    !peutEngager(role, "retirer_photo_apporteur")
  )
    return versLEcran(retour, "refuse");

  const motif = fd.get("motif");
  if (!estMotifRetraitPhotoConsole(motif)) return versLEcran(retour, "motif");
  const photoId = idSchema.safeParse(fd.get("photoId"));
  if (!photoId.success) return versLEcran(retour, "introuvable");

  let code: CodeRetrait;
  try {
    const ligne = await prisma.teamMemberPhoto.findUnique({
      where: { id: photoId.data },
      select: { apporteurId: true, etat: true },
    });
    if (!ligne?.apporteurId) code = "introuvable";
    else if (ligne.etat === "retiree") code = "deja";
    else {
      const r = await retirerPhotoParLaConsole({
        apporteurId: ligne.apporteurId,
        photoId: photoId.data,
        motif,
        adminUserId: userId,
      });
      code = r.ok ? (r.remise ? "ok_remise" : "ok") : r.code === "deja_retiree" ? "deja" : "echec";
    }
  } catch (e) {
    console.error("[ds25] retrait impossible", (e as Error)?.name ?? "inconnue");
    code = "echec";
  }
  try {
    revalidatePath("/[locale]/(admin)/[adminPrefix]/apporteurs/photos", "page");
  } catch {
    /* hors contexte Next (tests) */
  }
  return versLEcran(retour, code);
}
