// Relevé mensuel des apporteurs : action de la fiche « Établir un relevé rectificatif » (lot 4b).
// Crée une ligne `prepare` ; n'envoie RIEN. Garde : `peutEngager(role, "facturer")`.

"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { peutEngager } from "@/server/auth/habilitations";

import { etablirRectificatif } from "./rectificatif";
import { erreurNeutre } from "../nom-erreur-neutre";

export type EtatActionRectificatif =
  | { etat: "initial" }
  | { etat: "ok"; message: string; pdfHref?: string }
  | { etat: "erreur"; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function etablirRectificatifAction(
  _prev: EtatActionRectificatif,
  fd: FormData,
): Promise<EtatActionRectificatif> {
  const session = await auth();
  if (!session?.user?.id) return { etat: "erreur", message: "Session expirée : reconnectez-vous." };
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "facturer")) {
    return { etat: "erreur", message: "Seul un administrateur peut établir un rectificatif." };
  }
  const id = String(fd.get("id") ?? "").trim();
  if (!UUID.test(id)) return { etat: "erreur", message: "Relevé inconnu." };
  // Geste sensible : la case est posée par le formulaire, mais le serveur la redemande.
  if (fd.get("confirmer") !== "oui") {
    return { etat: "erreur", message: "Cochez la confirmation avant d'établir le rectificatif." };
  }
  try {
    const r = await etablirRectificatif(id, new Date());
    if (!r.ok) return { etat: "erreur", message: r.message };
    revalidatePath(adminPath("fr", "apporteurs/releves"));
    // Le numéro porte la période (REL-AAAA-MM-NNNN-Rn) : le lien se déduit sans toucher au calcul.
    const periode = /^REL-(\d{4}-\d{2})-/.exec(r.numero)?.[1];
    return {
      etat: "ok",
      message: `Rectificatif ${r.numero} préparé. Il n'est pas envoyé : vérifiez son PDF.`,
      ...(periode
        ? {
            pdfHref: `${adminPath("fr", `apporteurs/releves/${periode}/pdf`)}?numero=${encodeURIComponent(r.numero)}`,
          }
        : {}),
    };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-releve-rectificatif" },
    });
    return { etat: "erreur", message: "Rectificatif impossible. Réessayez." };
  }
}
