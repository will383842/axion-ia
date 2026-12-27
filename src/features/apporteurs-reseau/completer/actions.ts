// Actions de la console sur les compléments proposés. Administrateurs seulement : la valeur s'affiche.

"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { peutAgirSurLesApporteurs } from "@/server/auth/habilitations";

import { erreurNeutre } from "../nom-erreur-neutre";
import { refuserComplement, validerComplement, type ResultatComplement } from "./complements";

export type EtatComplement =
  { etat: "initial" } | { etat: "ok"; message: string } | { etat: "erreur"; message: string };

async function decider(
  fd: FormData,
  geste: (id: string, acteurId: string) => Promise<ResultatComplement>,
  reussite: string,
): Promise<EtatComplement> {
  const session = await auth();
  if (!session?.user?.id) return { etat: "erreur", message: "Session expirée : reconnectez-vous." };
  if (!peutAgirSurLesApporteurs((session.user as { role?: string }).role))
    return { etat: "erreur", message: "Réservé aux administrateurs." };
  const id = fd.get("id");
  try {
    const r = await geste(typeof id === "string" ? id : "", session.user.id);
    if (!r.ok) return { etat: "erreur", message: r.message };
    revalidatePath(adminPath("fr", "apporteurs/entreprises"));
    return { etat: "ok", message: reussite };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-complement" },
    });
    return { etat: "erreur", message: "Opération impossible. Réessayez." };
  }
}

export async function validerComplementAction(
  _prev: EtatComplement,
  fd: FormData,
): Promise<EtatComplement> {
  return decider(fd, validerComplement, "Complément validé.");
}

export async function refuserComplementAction(
  _prev: EtatComplement,
  fd: FormData,
): Promise<EtatComplement> {
  return decider(fd, refuserComplement, "Complément refusé.");
}
