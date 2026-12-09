/**
 * API PUBLIQUE du kit réseaux : ce que la session « espace apporteur » appelle, et rien d'autre. Elle n'importe
 * jamais un fichier de réseau directement. Un changement d'ici passe par un message à cette session.
 */
import "server-only";

import { rendreVisuel } from "./rendu/rendu";
import type { CleReseau, FichierKit, PersonneKit } from "./types";

export { kitDe } from "./catalogue-reseaux";
export { lirePersonneKit } from "./personne";
export type * from "./types";
export { CLES_RESEAUX } from "./types";

/** Rendu d'un visuel. `null` = visuel inconnu ou pas encore disponible : la route répond 404. */
export function rendreVisuelKit(
  p: PersonneKit,
  reseau: CleReseau,
  visuel: string,
  opts?: { format?: "png" | "svg" },
): Promise<FichierKit | null> {
  return rendreVisuel(p, reseau, visuel, { format: opts?.format ?? "png" });
}
