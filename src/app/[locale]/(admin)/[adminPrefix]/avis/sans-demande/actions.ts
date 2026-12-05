"use server";

// Actions de l'écran « Prestations sans demande » : envoi à la main (avec adresse saisie si la
// fiche n'en a pas) et « Ne pas solliciter ». `super_admin` seulement : ces gestes écrivent à,
// ou écartent, des personnes réelles. Journal : identifiants de devis seulement, jamais d'adresse.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { MOTIFS_REVOCATION_INVITATION } from "@/lib/reviews/config";
import { effetMotifRevocation } from "@/lib/reviews/motifs-sollicitation";
import { demanderAvisPourDevis, ecarterPrestation } from "@/server/reviews/invitations-clients";

const ECRAN = () => adminPath("fr", "avis/sans-demande");

function retour(message?: string, ok = false): never {
  const q = message ? `?${ok ? "ok" : "erreur"}=${encodeURIComponent(message)}` : "";
  redirect(`${ECRAN()}${q}`);
}

async function superAdmin(): Promise<string> {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user?.id || role !== "super_admin") retour("Réservé au super administrateur.");
  return session!.user!.id!;
}

async function journal(userId: string, action: string, devisId: string, changes: object) {
  try {
    await prisma.activityLog.create({
      data: { adminUserId: userId, action, targetType: "devis", targetId: devisId, changes },
    });
  } catch {
    // le journal ne doit pas défaire le geste
  }
}

const idSchema = z.string().uuid();

export async function demanderAvisManuelForm(fd: FormData): Promise<void> {
  const userId = await superAdmin();
  const id = idSchema.safeParse(fd.get("devisId"));
  if (!id.success) retour("Prestation introuvable.");
  const brut = String(fd.get("email") ?? "").trim();
  if (brut && !z.string().email().safeParse(brut).success)
    retour("Cette adresse e-mail n'est pas valide.");
  const r = await demanderAvisPourDevis(id.data!, "manuel", "console", new Date(), brut || null);
  await journal(userId, "avis.demande_manuelle", id.data!, { statut: r.statut });
  revalidatePath(ECRAN());
  if (r.statut === "creee") retour("Demande créée : elle partira au prochain passage.", true);
  if (r.statut === "deja_demandee") retour("Cette prestation a déjà une demande.");
  const textes: Record<string, string> = {
    aucune_adresse: "Aucune adresse : saisissez-en une.",
    adresse_deja_sollicitee: "Cette adresse a déjà été sollicitée il y a moins de 90 jours.",
    adresse_ne_pas_solliciter: "Cette adresse est marquée « Ne pas solliciter ».",
    devis_introuvable: "Prestation introuvable.",
    interrupteur_eteint:
      "Les demandes d'avis aux clients sont éteintes : rien n'est envoyé tant qu'on ne les rallume pas dans les Réglages.",
    avant_activation:
      "Cette prestation a été livrée avant l'allumage des demandes : elle n'est jamais sollicitée.",
    evenement_sans_date:
      "Cette prestation n'a pas de date de livraison : impossible de savoir si une demande est permise.",
  };
  retour(textes[r.raison] ?? "Demande impossible.");
}

export async function nePasSolliciterForm(fd: FormData): Promise<void> {
  const userId = await superAdmin();
  const id = idSchema.safeParse(fd.get("devisId"));
  if (!id.success) retour("Prestation introuvable.");
  const motif = MOTIFS_REVOCATION_INVITATION.find((m) => m === fd.get("motif")) ?? "autre";
  const r = await ecarterPrestation(id.data!, motif, "console");
  await journal(userId, "avis.ne_pas_solliciter", id.data!, { motif, resultat: r });
  revalidatePath(ECRAN());
  if (r === "ecartee")
    retour(
      `Prestation écartée : aucune demande ne sera envoyée. ${effetMotifRevocation(motif)}`,
      true,
    );
  retour(r === "deja_traitee" ? "Cette prestation a déjà une demande." : "Prestation introuvable.");
}
