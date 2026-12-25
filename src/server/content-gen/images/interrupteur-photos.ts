/** Interrupteur des photos Unsplash des nouveaux articles (module léger, sans dépendance). */

/**
 * F122 (19/12/2026) : les photos Unsplash des nouveaux articles sont ACTIVES par défaut ;
 * `HERO_PHOTOS_LEGACY=false` (ou 0, off, non) les coupe : plus aucun appel Unsplash, plus aucune
 * réservation de photo, la page affiche l'illustration de sa rubrique. Les articles déjà publiés
 * gardent leur photo, rien n'est supprimé.
 */
export function heroPhotosActif(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env["HERO_PHOTOS_LEGACY"] ?? "").trim().toLowerCase();
  return !["false", "0", "off", "non"].includes(v);
}
