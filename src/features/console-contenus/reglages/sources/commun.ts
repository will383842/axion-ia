// Ce que les trois pages Sources, Photos et Phrases partagent (lot A2) : qui peut agir, et le
// rafraîchissement après une écriture. SERVEUR seulement (sans "use server" : rien n'est exposé).

import "server-only";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { peutLancerCampagne } from "../../campagnes/droit-lancer";
import { rafraichirCompteurs } from "../../contrat-serveur";
import { lienReglage, type PageReglage } from "../../liens";

export const MESSAGE_SANS_DROIT = "Votre accès ne permet pas de modifier ce réglage.";

export async function roleCourant(): Promise<string | null> {
  const session = (await auth().catch(() => null)) as { user?: { role?: string | null } } | null;
  return session?.user?.role ?? null;
}

/** Retirer ou désactiver reste réservé aux administrateurs (l'action serveur le vérifie aussi). */
export const peutSupprimer = (role: string | null): boolean =>
  role === "admin" || role === "super_admin";

/** Refus si le préfixe n'est pas configuré ou si le rôle ne permet pas d'écrire ; sinon `null`. */
export async function refusAcces(): Promise<ResultatAction | null> {
  if (prefixeAdminAttendu() && peutLancerCampagne(await roleCourant())) return null;
  return { ok: false, message: MESSAGE_SANS_DROIT };
}

export function rafraichirReglage(nom: PageReglage): void {
  const prefixe = prefixeAdminAttendu();
  if (prefixe) revalidatePath(lienReglage(prefixe, nom));
  rafraichirCompteurs();
}
