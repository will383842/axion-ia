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
    return { ok: false, message: messageCoupure() };
  }
}

/** Le message exact d'un appel qui a levé : hors ligne, ou erreur du serveur. */
export function messageCoupure(): string {
  const horsLigne = typeof navigator !== "undefined" && navigator.onLine === false;
  return horsLigne ? MESSAGE_HORS_LIGNE : MESSAGE_ERREUR_SERVEUR;
}

/** Issue d'un appel qui a LEVÉ : `coupure` le distingue d'un refus rendu par le serveur. */
export type Coupure = { ok: false; erreur: string; champs?: undefined; coupure: true };

/** Comme `appelSur`, pour les actions des entreprises présentées, dont l'issue porte `etat`. */
export async function appelSurEtat<T extends { etat: string }>(
  appel: () => Promise<T>,
): Promise<T | { etat: "erreur"; message: string; coupure: true }> {
  try {
    return await appel();
  } catch {
    return { etat: "erreur", message: messageCoupure(), coupure: true };
  }
}

/** Comme `appelSur`, pour les actions de « Collaborateurs », dont le refus porte `erreur`. */
export async function appelSurErreur<T extends { ok: boolean }>(
  appel: () => Promise<T>,
): Promise<T | Coupure> {
  try {
    return await appel();
  } catch {
    return { ok: false, erreur: messageCoupure(), coupure: true };
  }
}
