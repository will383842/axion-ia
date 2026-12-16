import { draftMode } from "next/headers";
import { auth } from "@/auth";

/**
 * Vrai seulement si l'aperçu est activé ET que la session est celle d'un admin.
 * Le cookie `draftMode` seul ne suffit pas : son secret figure dans le manifeste de l'image, donc un cookie
 * peut être fabriqué. `auth()` n'est appelé que quand le cookie est présent : le public reste statique.
 * Ne jette jamais : hors contexte de requête (génération statique), l'aperçu est « éteint ».
 */
export async function lireApercu(): Promise<boolean> {
  try {
    if (!(await draftMode()).isEnabled) return false;
    const role = ((await auth())?.user as { role?: string } | undefined)?.role;
    return role === "admin" || role === "super_admin";
  } catch {
    return false;
  }
}
