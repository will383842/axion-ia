// Voir les campagnes demande le même droit que les lancer (`requireAdmin`), pas plus.
// Les autres rôles de la console lisent ce message au lieu d'un écran en erreur.

export function SansAccesCampagnes() {
  return <p role="status">Votre accès ne permet pas de voir les campagnes.</p>;
}
