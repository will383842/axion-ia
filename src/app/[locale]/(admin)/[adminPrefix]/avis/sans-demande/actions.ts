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
import {
  demanderAvisPourPrestation,
  ecarterPrestationSansDevis,
} from "@/server/reviews/signaux-fin-prestation";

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
  const brut = String(fd.get("email") ?? "").trim();
  if (brut && !z.string().email().safeParse(brut).success)
    retour("Cette adresse e-mail n'est pas valide.");
  const id = idSchema.safeParse(fd.get("devisId"));
  const sansDevis = z
    .object({
      entiteType: z.enum([
        "TrainingSession",
        "AuditMission",
        "CoachingContract",
        "CoachingSession",
        "FactureFormation",
      ]),
      entiteId: z.string().uuid(),
    })
    .safeParse({ entiteType: fd.get("entiteType"), entiteId: fd.get("entiteId") });
  if (!id.success && !sansDevis.success) retour("Prestation introuvable.");
  const r = id.success
    ? await demanderAvisPourDevis(id.data, "manuel", "console", new Date(), brut || null)
    : await demanderAvisPourPrestation(
        sansDevis.data!.entiteType,
        sansDevis.data!.entiteId,
        brut || null,
      );
  const cibleJournal = id.success ? id.data : sansDevis.data!.entiteId;
  await journal(userId, "avis.demande_manuelle", cibleJournal, { statut: r.statut });
  revalidatePath(ECRAN());
  if (r.statut === "creee") retour("Demande créée : elle partira au prochain passage.", true);
  if (r.statut === "deja_demandee") retour("Cette prestation a déjà une demande.");
  const textes: Record<string, string> = {
    aucune_adresse: "Aucune adresse : saisissez-en une.",
    adresse_deja_sollicitee: "Cette adresse a déjà été sollicitée il y a moins de 90 jours.",
    adresse_ne_pas_solliciter: "Cette adresse est marquée « Ne pas solliciter ».",
    devis_introuvable: "Prestation introuvable.",
    prestation_introuvable: "Prestation introuvable (terminée depuis plus d'un an ?).",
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
  const sansDevis = z
    .object({
      entiteType: z.enum([
        "TrainingSession",
        "AuditMission",
        "CoachingContract",
        "CoachingSession",
        "FactureFormation",
      ]),
      entiteId: z.string().uuid(),
    })
    .safeParse({ entiteType: fd.get("entiteType"), entiteId: fd.get("entiteId") });
  if (!id.success && !sansDevis.success) retour("Prestation introuvable.");
  const motif = MOTIFS_REVOCATION_INVITATION.find((m) => m === fd.get("motif")) ?? "autre";
  const r = id.success
    ? await ecarterPrestation(id.data, motif, "console")
    : await ecarterPrestationSansDevis(
        sansDevis.data!.entiteType,
        sansDevis.data!.entiteId,
        motif,
        "console",
      );
  const cible = id.success ? id.data : sansDevis.data!.entiteId;
  await journal(userId, "avis.ne_pas_solliciter", cible, { motif, resultat: r });
  revalidatePath(ECRAN());
  if (r === "ecartee")
    retour(
      `Prestation écartée : aucune demande ne sera envoyée. ${effetMotifRevocation(motif)}`,
      true,
    );
  retour(r === "deja_traitee" ? "Cette prestation a déjà une demande." : "Prestation introuvable.");
}
