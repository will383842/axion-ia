/**
 * Clé de la refonte pour les cas concrets : « cas-concrets ».
 *
 * `src/lib/refonte/pages.ts` n'est pas modifié par ce lot : la clé y sera AJOUTÉE par le pilote. Tant qu'elle n'existe
 * pas, la lecture se replie sur « ancienne » : routes neuves en 404, rien dans le hub, rien au plan du site.
 *
 * Aucun cookie, aucun en-tête, aucune variable d'environnement : une page statique le reste.
 */
import { REFONTE } from "@/lib/refonte/pages";

export const CLE_CAS_CONCRETS = "cas-concrets";

/** Valeur de la clé dans `pages.ts`, ou « ancienne » si la clé n'y est pas encore. */
export function valeurCleCasConcrets(
  pages: Readonly<Record<string, string>> = REFONTE.pages,
): "ancienne" | "nouvelle" {
  return pages[CLE_CAS_CONCRETS] === "nouvelle" ? "nouvelle" : "ancienne";
}

/** Vrai seulement si la clé vaut « nouvelle ». Décidé à la construction. */
export function casConcretsAllumes(pages?: Readonly<Record<string, string>>): boolean {
  return valeurCleCasConcrets(pages) === "nouvelle";
}
