"use server";

/**
 * [CON-2c] Liste des apporteurs : « Envoyer l'invitation à la sélection ».
 * Administrateur revérifié AVANT toute lecture ; interrupteurs ensuite ; retour par l'adresse (formulaire natif).
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import {
  inviterSelection,
  messageSelection,
} from "@/features/apporteurs-reseau/page-equipe-invitation-groupee";
import { idSchema } from "@/lib/equipe/console/schemas";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { exigerAdministrateur } from "@/server/equipe-garde";

import type { ResultatAction } from "./collaborateurs";

/** Cœur testable : renvoie le message à montrer à Will. */
export async function inviterSelectionAction(
  ids: unknown,
): Promise<ResultatAction<{ message: string }>> {
  let admin: { userId: string };
  try {
    admin = await exigerAdministrateur();
  } catch {
    return { ok: false, erreur: "Accès réservé aux administrateurs." };
  }
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.invitationGroupee))) {
    return { ok: false, erreur: "L'envoi groupé n'est pas encore allumé." };
  }
  if (!(await maPageV2Active())) {
    return { ok: false, erreur: "L'invitation n'est pas encore allumée." };
  }
  const liste = Array.isArray(ids) ? ids : [];
  const valides = liste.flatMap((i) => {
    const r = idSchema.safeParse(i);
    return r.success ? [r.data] : [];
  });
  if (valides.length !== liste.length) return { ok: false, erreur: "Identifiant invalide." };
  const r = await inviterSelection(valides, admin, new Date());
  if (!r.ok) return { ok: false, erreur: r.erreur };
  return { ok: true, message: messageSelection(r.bilan) };
}

/** Formulaire natif de la liste : cases `ids`, retour sur l'onglet avec le message dans l'adresse. */
export async function envoyerInvitationsSelectionFormAction(fd: FormData): Promise<void> {
  const prefixe = String(fd.get("adminPrefix") ?? "");
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(prefixe)) throw new Error("préfixe invalide");
  const retour = `/fr/${prefixe}/apporteurs?onglet=actifs`;
  const ids = fd.getAll("ids").filter((v): v is string => typeof v === "string");
  const r = await inviterSelectionAction(ids);
  try {
    revalidatePath("/[locale]/[adminPrefix]/apporteurs", "page");
  } catch {
    /* hors contexte Next (tests) : confort */
  }
  const message = r.ok ? r.message : r.erreur;
  redirect(`${retour}&groupe=${r.ok ? "ok" : "refus"}&message=${encodeURIComponent(message)}`);
}
