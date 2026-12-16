"use server";

/**
 * [Partie B, PR 12] Console : compléter le SIRET d'une demande affectée. Rôle administrateur revérifié avant tout accès
 * base. La réservation naît datée de la RÉCEPTION de la demande (D13 révisée), jamais de la date du geste.
 * Une ligne `TeamMemberEvent` (identifiant d'administrateur, jamais un nom). Aucun envoi.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { libererCasATrancher } from "@/features/apporteurs-reseau/affectation-demande-page";
import {
  attribuerCasATrancher,
  completerSiretConsole,
} from "@/features/apporteurs-reseau/suivi-demande-page";
import { prisma } from "@/lib/prisma";
import { exigerAdministrateur } from "@/server/equipe-garde";

export type ResultatSiretConsole = { ok: true; message: string } | { ok: false; erreur: string };

const idSchema = z.string().uuid();

// ⛔ Aucune de ces actions ne prend de date : une fonction exportée d'un module « use server » est appelable depuis le
// navigateur avec des arguments arbitraires. La date d'identification fixe la réservation, donc une commission : elle
// est TOUJOURS l'heure du serveur.
export async function completerSiretDemande(
  demandeId: string,
  siret: string,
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
    const r = await completerSiretConsole(id.data, siret, admin.userId, new Date());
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

async function tracer(demandeId: string, action: string, acteur: string): Promise<void> {
  try {
    const d = await prisma.teamMemberDemande.findUnique({
      where: { id: demandeId },
      select: { memberId: true },
    });
    if (d)
      await prisma.teamMemberEvent.create({
        data: { memberId: d.memberId, action, actor: acteur, details: { demandeId } },
      });
  } catch {
    // La trace manque, la décision est écrite.
  }
}

/** Console : attribue un cas à trancher à la personne (jamais devant une réservation antérieure). */
export async function attribuerDemande(
  demandeId: string,
  siret: string | null,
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
    const r = await attribuerCasATrancher(id.data, admin.userId, siret, new Date());
    if (!r.ok) return { ok: false, erreur: r.message };
    await tracer(id.data, "demande.attribuee", admin.userId);
    revalidatePath("/[locale]/[adminPrefix]/collaborateurs/demandes/suivi", "page");
    return { ok: true, message: "Cas tranché." };
  } catch {
    return { ok: false, erreur: "Le cas n'a pas pu être tranché." };
  }
}

/** Console : libère un cas à trancher (la personne n'obtient pas l'entreprise ; décision terminale). */
export async function libererDemande(demandeId: string): Promise<ResultatSiretConsole> {
  let admin: Awaited<ReturnType<typeof exigerAdministrateur>>;
  try {
    admin = await exigerAdministrateur();
  } catch {
    return { ok: false, erreur: "Accès réservé aux administrateurs." };
  }
  const id = idSchema.safeParse(demandeId);
  if (!id.success) return { ok: false, erreur: "Demande illisible." };
  try {
    const r = await libererCasATrancher(id.data, new Date());
    if (!r.ok) return { ok: false, erreur: r.message };
    await tracer(id.data, "demande.liberee", admin.userId);
    revalidatePath("/[locale]/[adminPrefix]/collaborateurs/demandes/suivi", "page");
    return { ok: true, message: "Cas libéré." };
  } catch {
    return { ok: false, erreur: "Le cas n'a pas pu être libéré." };
  }
}

export async function attribuerDemandeForm(formData: FormData): Promise<void> {
  await attribuerDemande(
    String(formData.get("demandeId") ?? ""),
    String(formData.get("siret") ?? "") || null,
  );
}

export async function libererDemandeForm(formData: FormData): Promise<void> {
  await libererDemande(String(formData.get("demandeId") ?? ""));
}
