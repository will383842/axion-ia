/**
 * Identifiant aléatoire d'UN envoi de formulaire, gardé d'un essai à l'autre :
 * le serveur reconnaît un renvoi dont la réponse s'était perdue.
 *
 * Navigateur trop ancien : chaîne vide, et le serveur accepte sans ce contrôle.
 */
export function nouvelIdentifiantEnvoi(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return "";
  }
}
