"use server";

/**
 * [B3a2] Fiche apporteur de la console : « Inviter à créer sa page » (#1) et « Demander le nouvel accord » (#5).
 * Administrateur revérifié AVANT toute lecture ; interrupteur `equipe.ma_page_v2` ensuite. L'e-mail part par la file.
 */
import { revalidatePath } from "next/cache";

import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import {
  envoyerInvitationPage,
  noterInvitationRang0,
} from "@/features/apporteurs-reseau/page-equipe-invitation";
import { phraseMotifSansInvitation } from "@/features/apporteurs-reseau/page-equipe-invitation-motifs";
import { idSchema } from "@/lib/equipe/console/schemas";
import { exigerAdministrateur } from "@/server/equipe-garde";

import type { ResultatAction } from "./collaborateurs";

const ERREUR_ACCES = "Accès réservé aux administrateurs.";
const ERREUR_GENERIQUE = "Invitation impossible pour ce dossier.";

async function inviter(
  apporteurId: unknown,
  variante: "invitation" | "accord_v2",
): Promise<ResultatAction<{ message?: string }>> {
  let admin: { userId: string };
  try {
    admin = await exigerAdministrateur();
  } catch {
    return { ok: false, erreur: ERREUR_ACCES };
  }
  const id = idSchema.safeParse(apporteurId);
  if (!id.success) return { ok: false, erreur: "Identifiant invalide." };
  if (!(await maPageV2Active())) {
    return { ok: false, erreur: "L'invitation n'est pas encore allumée." };
  }
  const maintenant = new Date();
  const r = await envoyerInvitationPage({
    apporteurId: id.data,
    variante,
    rappel: 0,
    maintenant,
  });
  if (typeof r === "string") return { ok: false, erreur: phraseMotifSansInvitation(r) };
  // Rang 0 : ouvre les rappels (B4) et empêche l'envoi automatique de doubler cette invitation.
  await noterInvitationRang0({
    apporteurId: id.data,
    variante,
    source: "console",
    jobId: r.jobId,
    resultat: r.resultat,
    enfileeAt: maintenant,
    parId: admin.userId,
  }).catch(() => undefined);
  try {
    revalidatePath(`/[locale]/[adminPrefix]/apporteurs/${id.data}`, "page");
  } catch {
    /* hors contexte Next (tests) : confort */
  }
  if (r.resultat === "envoye") return { ok: true, message: "Invitation envoyée." };
  if (r.resultat === "en-validation") {
    return { ok: true, message: "Invitation garée dans « E-mails à valider »." };
  }
  if (r.resultat === "retenu") {
    return { ok: false, erreur: "Non envoyée : la personne s'est opposée aux sollicitations." };
  }
  return { ok: false, erreur: ERREUR_GENERIQUE };
}

export async function inviterACreerSaPageAction(
  apporteurId: unknown,
): Promise<ResultatAction<{ message?: string }>> {
  return inviter(apporteurId, "invitation");
}

export async function demanderNouvelAccordAction(
  apporteurId: unknown,
): Promise<ResultatAction<{ message?: string }>> {
  return inviter(apporteurId, "accord_v2");
}
