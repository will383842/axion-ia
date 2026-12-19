"use server";

/**
 * [E3] Gestes de la console « Demandes des pages » : « Noter le rappel » et « Changer l'issue ».
 * Rôle administrateur revérifié dans chaque geste, avant tout accès base. Chaque geste écrit une
 * ligne `TeamMemberEvent` (identifiant d'administrateur, jamais un nom). Aucun envoi.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { HORS_REGIME_APPEL, REGIME_APPEL_V4 } from "@/features/apporteurs-reseau/option-appel";
import { prisma } from "@/lib/prisma";
import { exigerAdministrateur, type AdministrateurEquipe } from "@/server/equipe-garde";
import { ISSUES } from "@/server/equipe/demandes/console";

export type ResultatDemande = { ok: true; message: string } | { ok: false; erreur: string };

const ERREUR_ACCES = "Accès réservé aux administrateurs.";
const idSchema = z.string().uuid();

async function adminOuRefus(): Promise<AdministrateurEquipe | null> {
  try {
    return await exigerAdministrateur();
  } catch {
    return null;
  }
}

async function trace(memberId: string, action: string, actor: string, demandeId: string) {
  try {
    await prisma.teamMemberEvent.create({
      data: { memberId, action, actor, details: { demandeId } },
    });
  } catch {
    // La trace manque, le geste est écrit : on ne le défait pas.
  }
}

export async function noterRappelDemande(
  demandeId: string,
  issue: "joint" | "pas_joint",
  maintenant: Date = new Date(),
): Promise<ResultatDemande> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const id = idSchema.safeParse(demandeId);
  if (!id.success || (issue !== "joint" && issue !== "pas_joint")) {
    return { ok: false, erreur: "Demande illisible." };
  }
  try {
    const d = await prisma.teamMemberDemande.findUnique({
      where: { id: id.data },
      select: { memberId: true },
    });
    if (!d) return { ok: false, erreur: "Demande introuvable." };
    const n = await prisma.teamMemberDemande.updateMany({
      where: { id: id.data, rappelAxionAt: null },
      data: { rappelAxionAt: maintenant, rappelAxionPar: admin.userId, rappelAxionIssue: issue },
    });
    if (n.count !== 1) {
      // Un second appel après « pas joint » : le client est enfin joint, une seule fois.
      const m =
        issue === "joint"
          ? await prisma.teamMemberDemande.updateMany({
              where: { id: id.data, rappelAxionIssue: "pas_joint" },
              data: { rappelAxionIssue: "joint" },
            })
          : { count: 0 };
      if (m.count !== 1) return { ok: false, erreur: "Le rappel est déjà noté." };
    }
    await trace(d.memberId, "demande.rappel", admin.userId, id.data);
    revalidatePath("/[locale]/[adminPrefix]/collaborateurs/demandes", "page");
    return { ok: true, message: "Rappel noté." };
  } catch {
    return { ok: false, erreur: "Le rappel n'a pas pu être noté." };
  }
}

export async function changerIssueDemande(
  demandeId: string,
  issue: string,
  maintenant: Date = new Date(),
): Promise<ResultatDemande> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const id = idSchema.safeParse(demandeId);
  const valeur = z.enum(ISSUES).safeParse(issue);
  if (!id.success || !valeur.success) return { ok: false, erreur: "Demande illisible." };
  try {
    const d = await prisma.teamMemberDemande.findUnique({
      where: { id: id.data },
      select: { memberId: true },
    });
    if (!d) return { ok: false, erreur: "Demande introuvable." };
    await prisma.teamMemberDemande.update({
      where: { id: id.data },
      data: { issue: valeur.data, issueAt: maintenant },
      // Select explicite : sans lui, Prisma relit TOUTES les colonnes (dont celles du régime garde) et lève
      // P2022 tant que la migration n'est pas passée côté base.
      select: { id: true },
    });
    await trace(d.memberId, "demande.issue", admin.userId, id.data);
    revalidatePath("/[locale]/[adminPrefix]/collaborateurs/demandes", "page");
    return { ok: true, message: "Issue enregistrée." };
  } catch {
    return { ok: false, erreur: "L'issue n'a pas pu être enregistrée." };
  }
}

/**
 * « Reprendre la main » (fenêtre en cours seulement) : le tour d'Axion-IA.com commence tout de
 * suite. Un clic, sans confirmation ; la personne n'est pas prévenue par e-mail.
 */
export async function reprendreLaMainDemande(
  demandeId: string,
  maintenant: Date = new Date(),
): Promise<ResultatDemande> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const id = idSchema.safeParse(demandeId);
  if (!id.success) return { ok: false, erreur: "Demande illisible." };
  try {
    const d = await prisma.teamMemberDemande.findUnique({
      where: { id: id.data },
      select: { memberId: true, fenetreRappelFinAt: true, regime: true },
    });
    // Régime appel : l'équipe reprend à l'échéance de l'offre, pas à la main (sinon l'index de l'option resterait tenu).
    if (d?.regime === REGIME_APPEL_V4) {
      return {
        ok: false,
        erreur: "Cette demande revient à l'équipe d'elle-même à l'échéance de l'offre.",
      };
    }
    // Régime inconnu : pas de fenêtre à reprendre (la file de la console ne propose pas le bouton non plus).
    if (d?.regime && d.regime !== "garde_v3") {
      return { ok: false, erreur: "Aucune fenêtre en cours pour cette demande." };
    }
    if (!d || !d.fenetreRappelFinAt || d.fenetreRappelFinAt.getTime() <= maintenant.getTime()) {
      return { ok: false, erreur: "Aucune fenêtre en cours pour cette demande." };
    }
    const n = await prisma.teamMemberDemande.updateMany({
      where: {
        id: id.data,
        repriseAt: null,
        rappelPersonneAt: null,
        rappelAxionAt: null,
        ...HORS_REGIME_APPEL,
      },
      data: { repriseAt: maintenant, repriseMotif: "will", reprisePar: admin.userId },
    });
    if (n.count !== 1) return { ok: false, erreur: "Aucune fenêtre en cours pour cette demande." };
    try {
      await prisma.teamMemberEvent.create({
        data: {
          memberId: d.memberId,
          action: "demande.reprise",
          actor: admin.userId,
          details: { demandeId: id.data, motif: "will" },
        },
      });
    } catch {
      // La trace manque, la reprise est écrite.
    }
    revalidatePath("/[locale]/[adminPrefix]/collaborateurs/demandes", "page");
    return { ok: true, message: "C'est à Axion-IA.com de rappeler ce client." };
  } catch {
    return { ok: false, erreur: "La reprise en main n'a pas pu être écrite." };
  }
}

/** Enveloppes de formulaire (retour vide) : le résultat est relu à l'affichage suivant. */
export async function noterRappelForm(formData: FormData): Promise<void> {
  const issue = formData.get("issue") === "pas_joint" ? "pas_joint" : "joint";
  await noterRappelDemande(String(formData.get("demandeId") ?? ""), issue);
}

export async function changerIssueForm(formData: FormData): Promise<void> {
  await changerIssueDemande(
    String(formData.get("demandeId") ?? ""),
    String(formData.get("issue") ?? ""),
  );
}

export async function reprendreLaMainForm(formData: FormData): Promise<void> {
  await reprendreLaMainDemande(String(formData.get("demandeId") ?? ""));
}
