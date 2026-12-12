/**
 * API PUBLIQUE du kit réseaux : ce que la session « espace apporteur » appelle, et rien d'autre. Elle n'importe
 * jamais un fichier de réseau directement. Un changement d'ici passe par un message à cette session.
 */
import "server-only";

import { googleFiche } from "./google-fiche";
import { rendreVisuel } from "./rendu/rendu";
import { specVisuel } from "./zones";
import type { CleReseau, FichierKit, PersonneKit } from "./types";

export { kitDe } from "./catalogue-reseaux";
export { googleFiche } from "./google-fiche";
export { lirePersonneKit } from "./personne";
export type * from "./types";
export { CLES_RESEAUX } from "./types";

/**
 * Rendu d'un visuel. `null` = visuel inconnu ou pas encore disponible : la route répond 404.
 * Google : `null` si l'interrupteur `equipe.kit_google_fiche_officielle` est éteint ou le lien de la fiche vide, et
 * TOUJOURS `null` pour les visuels `reserveConsole` (logo, couverture : réservés à la console, jamais au collaborateur).
 */
export async function rendreVisuelKit(
  p: PersonneKit,
  reseau: CleReseau,
  visuel: string,
  opts?: { format?: "png" | "svg"; apercu?: boolean; signal?: AbortSignal },
): Promise<FichierKit | null> {
  if (reseau === "google-business") {
    if (specVisuel(reseau, visuel)?.reserveConsole) return null;
    if ((await googleFiche()) === null) return null;
  }
  return rendreVisuel(p, reseau, visuel, {
    format: opts?.format ?? "png",
    apercu: opts?.apercu === true,
    ...(opts?.signal ? { signal: opts.signal } : {}),
  });
}
