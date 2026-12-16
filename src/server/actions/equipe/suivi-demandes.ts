"use server";

/**
 * [Partie B, PR 12] Console : compléter le SIRET d'une demande affectée. Rôle administrateur revérifié avant tout accès
 * base. La réservation naît datée de la RÉCEPTION de la demande (D13 révisée), jamais de la date du geste.
 * Une ligne `TeamMemberEvent` (identifiant d'administrateur, jamais un nom). Aucun envoi.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { completerSiretConsole } from "@/features/apporteurs-reseau/suivi-demande-page";
import { prisma } from "@/lib/prisma";
import { exigerAdministrateur } from "@/server/equipe-garde";

export type ResultatSiretConsole = { ok: true; message: string } | { ok: false; erreur: string };

const idSchema = z.string().uuid();

export async function completerSiretDemande(
  demandeId: string,
  siret: string,
  maintenant: Date = new Date(),
): Promise<ResultatSiretConsole> {
  let admin: Awaited<ReturnType<typeof exigerAdministrateur>>;
  try {
    admin = await exigerAdministrateur();
  } catch {
    return { ok: false, erreur: "Accès réservé aux administrateurs." };
  }
  const id = idSchema.safeParse(demandeId);
  if (!id.success) return { ok: false, erreur: "Demande illisible." };
  try {
    const r = await completerSiretConsole(id.data, siret, admin.userId, maintenant);
    if (!r.ok) return { ok: false, erreur: r.message };
    try {
      const d = await prisma.teamMemberDemande.findUnique({
        where: { id: id.data },
        select: { memberId: true },
      });
      if (d)
        await prisma.teamMemberEvent.create({
          data: {
            memberId: d.memberId,
            action: "demande.siret_complete",
            actor: admin.userId,
            details: { demandeId: id.data },
          },
        });
    } catch {
      // La trace manque, le geste est écrit.
    }
    revalidatePath("/[locale]/[adminPrefix]/collaborateurs/demandes/suivi", "page");
    return { ok: true, message: "SIRET complété." };
  } catch {
    return { ok: false, erreur: "Le SIRET n'a pas pu être complété." };
  }
}

export async function completerSiretDemandeForm(formData: FormData): Promise<void> {
  await completerSiretDemande(
    String(formData.get("demandeId") ?? ""),
    String(formData.get("siret") ?? ""),
  );
}
