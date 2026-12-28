// Qui voit les campagnes : les mêmes rôles que `requireAdmin` (actions content-gen), pas plus.
// Les autres rôles de la console lisent ce message au lieu d'un écran en erreur.

export function voitLesCampagnes(role: string | null | undefined): boolean {
  return role === "super_admin" || role === "admin" || role === "editor";
}

export function SansAccesCampagnes() {
  return <p role="status">Votre accès ne permet pas de voir les campagnes.</p>;
}
