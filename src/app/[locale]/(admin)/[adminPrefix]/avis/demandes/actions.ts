"use server";

// Actions des écrans « Demandes d'avis » : interrupteur et révocation. `super_admin` seulement :
// allumer un envoi automatique est un geste qui engage Axion-IA vis-à-vis de personnes réelles.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { MOTIFS_REVOCATION_INVITATION, type MotifRevocationInvitation } from "@/lib/reviews/config";
import { PUBLICS_DEMANDES, type PublicDemandes } from "@/lib/reviews/demandes";
import { ecrireReglageDemandes } from "@/server/reviews/demandes-reglages";

async function superAdmin(): Promise<{ userId: string }> {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user?.id || role !== "super_admin") throw new Error("forbidden");
  return { userId: session.user.id };
}

function publicDe(fd: FormData): PublicDemandes {
  const v = fd.get("public");
  const trouve = PUBLICS_DEMANDES.find((p) => p === v);
  if (!trouve) throw new Error("public invalide");
  return trouve;
}

function retour(p: PublicDemandes, message?: string): never {
  const base = adminPath("fr", `avis/demandes/${p}`);
  redirect(message ? `${base}?erreur=${encodeURIComponent(message)}` : base);
}

export async function basculerDemandesForm(fd: FormData): Promise<void> {
  const { userId } = await superAdmin();
  const p = publicDe(fd);
  await ecrireReglageDemandes(p, fd.get("actif") === "true", userId);
  revalidatePath(adminPath("fr", `avis/demandes/${p}`));
  retour(p);
}

export async function revoquerInvitationForm(fd: FormData): Promise<void> {
  await superAdmin();
  const p = publicDe(fd);
  const id = fd.get("id");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) retour(p, "Identifiant invalide.");
  const brut = fd.get("motif");
  const motif: MotifRevocationInvitation =
    MOTIFS_REVOCATION_INVITATION.find((m) => m === brut) ?? "autre";
  // Atomique : une invitation déjà répondue ou déjà révoquée n'est pas touchée.
  const r = await prisma.reviewInvitation.updateMany({
    where: { id: id as string, utiliseeAt: null, revoqueeAt: null },
    data: { revoqueeAt: new Date(), revocationMotif: motif },
  });
  if (r.count === 0) retour(p, "Cette invitation est déjà répondue ou révoquée.");
  revalidatePath(adminPath("fr", `avis/demandes/${p}`));
  retour(p);
}
