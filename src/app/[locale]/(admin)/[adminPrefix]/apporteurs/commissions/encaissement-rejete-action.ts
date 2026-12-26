// Réseau d'apporteurs — « Encaissement rejeté » (lot 3-G3). Super administrateur SEUL, motif et
// confirmation obligatoires ; la session est relue à chaque appel.

"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import type { EtatActionCommission } from "@/features/apporteurs-reseau/actions-commissions";
import { rejeterEncaissement } from "@/features/apporteurs-reseau/facturation";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { adminPath } from "@/lib/admin-path";
import { peutEngager } from "@/server/auth/habilitations";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texte(fd: FormData, cle: string): string {
  const v = fd.get(cle);
  return typeof v === "string" ? v.trim() : "";
}

export async function rejeterEncaissementAction(
  _prev: EtatActionCommission,
  fd: FormData,
): Promise<EtatActionCommission> {
  // Import à l'appel : la page qui affiche le bloc ne charge pas l'authentification.
  const { auth } = await import("@/auth");
  const session = await auth();
  if (!session?.user?.id) return { etat: "erreur", message: "Session expirée : reconnectez-vous." };
  // `valider_prime` est le droit réservé au super administrateur seul.
  if (!peutEngager((session.user as { role?: string }).role, "valider_prime"))
    return {
      etat: "erreur",
      message: "Seul un super administrateur peut signaler un encaissement rejeté.",
    };
  const paymentId = texte(fd, "paymentId");
  if (!UUID.test(paymentId)) return { etat: "erreur", message: "Encaissement introuvable." };
  if (texte(fd, "confirmer") !== "oui")
    return { etat: "erreur", message: "Confirmez d'abord que la banque a rejeté ce paiement." };
  try {
    const r = await rejeterEncaissement({
      paymentId,
      motif: texte(fd, "motif"),
      acteurId: session.user.id,
    });
    if (!r.ok) return { etat: "erreur", message: r.message };
    revalidatePath(adminPath("fr", "apporteurs/commissions"));
    return { etat: "ok", message: r.message };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "encaissement-rejete" },
    });
    return { etat: "erreur", message: "Rien n'a été enregistré. Réessayez dans un instant." };
  }
}
