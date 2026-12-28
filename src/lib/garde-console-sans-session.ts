/**
 * Où envoyer une page de console rendue sans session utilisable (jeton révoqué
 * ou restreint à l'activation). `null` : laisser rendre.
 */
export function destinationSansSession(
  chemin: string | null,
  base: string,
  restreinte: boolean,
): string | null {
  if (chemin === null) return null;
  const sansBarre = chemin.replace(/\/$/, "");
  if (restreinte) return sansBarre === `${base}/2fa/setup` ? null : `${base}/2fa/setup`;
  return sansBarre === `${base}/login` ? null : `${base}/login`;
}
