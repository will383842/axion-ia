/**
 * Après une mise en ligne, une page déjà ouverte (ou servie pendant la bascule)
 * peut réclamer un fichier JavaScript ou CSS qui n'existe plus : le visiteur
 * tombait sur l'écran « 500 » alors que le serveur va bien (constaté le
 * 2026-12-04). Un rechargement rapporte la page et ses fichiers actuels.
 *
 * Jamais de boucle : un seul rechargement par fenêtre, mémorisé dans
 * `sessionStorage` ; si le stockage est refusé, on ne recharge pas.
 */

const CLE = "axion:rechargement-fichier-manquant";
export const FENETRE_ANTI_BOUCLE_MS = 5 * 60 * 1000;

const MOTIF =
  /Loading (CSS )?chunk [^ ]+ failed|Failed to load chunk|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;

export function estFichierManquant(error: { name?: string; message?: string }): boolean {
  return error.name === "ChunkLoadError" || MOTIF.test(error.message ?? "");
}

/** Rend `true` si un rechargement a été lancé. */
export function rechargerSiFichierManquant(
  error: { name?: string; message?: string },
  recharger: () => void = () => window.location.reload(),
): boolean {
  if (!estFichierManquant(error)) return false;
  // Hors ligne, recharger remplacerait notre écran par celui du navigateur.
  if (window.navigator.onLine === false) return false;
  try {
    const dernier = Number(window.sessionStorage.getItem(CLE) ?? 0);
    if (Date.now() - dernier < FENETRE_ANTI_BOUCLE_MS) return false;
    window.sessionStorage.setItem(CLE, String(Date.now()));
  } catch {
    return false;
  }
  recharger();
  return true;
}
