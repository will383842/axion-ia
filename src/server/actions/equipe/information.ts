"use server";

/**
 * Pause / reprise de l'information vers un collaborateur (fiche E11). Formulaire natif, rôle
 * administrateur revérifié, motif fermé obligatoire pour la pause. Aucun e-mail au collaborateur.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { idSchema } from "@/lib/equipe/console/schemas";
import { prisma } from "@/lib/prisma";
import { exigerAdministrateur } from "@/server/equipe-garde";
import { ecrireInformation, estMotifPause } from "@/server/equipe/demandes/reglages";

export async function basculerInformationAction(fd: FormData): Promise<void> {
  const admin = await exigerAdministrateur();
  const id = fd.get("id");
  if (typeof id !== "string" || !idSchema.safeParse(id).success)
    throw new Error("identifiant invalide");
  const prefixe = String(fd.get("adminPrefix") ?? "");
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(prefixe)) throw new Error("préfixe invalide");
  const fiche = `/${fd.get("locale") === "en" ? "en" : "fr"}/${prefixe}/collaborateurs/${id}`;
  const demande = fd.get("etat");
  const motif = fd.get("motif");
  let issue: "ok" | "refus" = "refus";
  if (demande === "reprise") {
    await ecrireInformation(id, "active", null, admin.userId);
    issue = "ok";
  } else if (demande === "pause" && estMotifPause(motif)) {
    await ecrireInformation(id, "pause", motif, admin.userId);
    issue = "ok";
  }
  if (issue === "ok") {
    // La fiche publique calcule au rendu la phrase qui promet une réponse (elle dépend de l'état d'information) :
    // sans cela, une personne mise en pause garderait la phrase « est prévenue » jusqu'à la prochaine régénération.
    try {
      const m = await prisma.teamMember.findUnique({ where: { id }, select: { slug: true } });
      if (m?.slug) revalidatePath(`/fr/equipe/${m.slug}`);
    } catch {
      // Jamais bloquant : la fiche se régénère d'elle-même (revalidate).
    }
  }
  redirect(`${fiche}?information=${issue}`);
}
