// Message lisible quand une action de modération des avis lève une exception de droits (L13).
//
// 🔴 `requireSuperAdmin()` LÈVE « forbidden » : un éditeur ou un administrateur qui cliquait sur
// « Publier » ou « Enregistrer la réponse » (boutons qu'il voyait) tombait sur la page d'erreur
// de la console au lieu d'un message. Ce module traduit l'exception ; les écrans cachent en plus
// les boutons réservés.

export const MESSAGE_RESERVE_SUPER_ADMIN =
  "Réservé au rôle super administrateur : vous ne pouvez pas faire ce geste.";

/** Message à afficher pour une exception de droits ; `null` si ce n'en est pas une. */
export function messageErreurDroits(err: unknown): string | null {
  const m = err instanceof Error ? err.message : "";
  if (m === "forbidden") return MESSAGE_RESERVE_SUPER_ADMIN;
  if (m === "unauthorized") return "Votre session a expiré : reconnectez-vous.";
  return null;
}
