"use server";

/** Console : « Répondu » sur un message reçu d'un apporteur. Réservé à qui peut agir sur eux. */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { adminPath } from "@/lib/admin-path";
import { peutAgirSurLesApporteurs } from "@/server/auth/habilitations";

import { requeteScellee } from "./message-scelle";
import { lireModeReponse, marquerMessageRepondu } from "./messages-recus";
import { signalerErreurReseau } from "./signaler";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function marquerMessageReponduAction(fd: FormData): Promise<void> {
  const { auth } = await import("@/auth");
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user?.id || !peutAgirSurLesApporteurs(role ?? "")) return;
  const id = String(fd.get("id") ?? "");
  const apporteurId = String(fd.get("apporteurId") ?? "");
  if (!UUID.test(id) || !UUID.test(apporteurId)) return;
  const fiche = adminPath("fr", `apporteurs/${apporteurId}`);
  let echec = false;
  try {
    // « mode » n'est envoyé que par l'écran Messages ; la fiche marque « Répondu » sans moyen.
    await marquerMessageRepondu(
      id,
      UUID.test(session.user.id) ? session.user.id : null,
      new Date(),
      lireModeReponse(fd.get("mode")),
    );
  } catch (err) {
    echec = true;
    signalerErreurReseau("apporteurs-message:repondu", err);
  }
  revalidatePath(fiche);
  revalidatePath(adminPath("fr", "apporteurs/messages"));
  if (echec)
    redirect(
      `${fiche}?onglet=echanges&${requeteScellee("erreur", "« Répondu » n'a pas été enregistré. Réessayez.")}`,
    );
}
