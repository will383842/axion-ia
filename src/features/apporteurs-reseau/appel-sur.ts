// ⚠️ AUCUN import (utilisé côté navigateur). Appel d'une Server Action de la console des
// apporteurs : si elle LÈVE malgré le filet serveur, on dit la vraie cause — hors ligne ou erreur
// du serveur — sans jamais afficher le texte de l'erreur (il peut porter un détail technique).

export const MESSAGE_HORS_LIGNE =
  "Connexion perdue : vérifiez votre réseau, puis réessayez. Rien n'a été confirmé.";
export const MESSAGE_ERREUR_SERVEUR =
  "Le serveur a rencontré une erreur. L'opération n'a peut-être pas abouti : rechargez la page pour le vérifier, puis réessayez.";

export async function appelSur<T extends { ok: boolean; message?: string }>(
  appel: () => Promise<T>,
): Promise<T | { ok: false; message: string }> {
  try {
    return await appel();
  } catch {
    const horsLigne = typeof navigator !== "undefined" && navigator.onLine === false;
    return { ok: false, message: horsLigne ? MESSAGE_HORS_LIGNE : MESSAGE_ERREUR_SERVEUR };
  }
}
