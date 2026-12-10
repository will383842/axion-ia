// Une offre est-elle EXPLICITEMENT ouverte au recrutement ?
//
// Les règles de Google for Jobs interdisent de baliser en `JobPosting` un poste qui
// n'est pas ouvert. Par défaut, toute offre est donc un « vivier » : la page reste
// en ligne et indexable, mais elle n'émet aucun `JobPosting`. Elle RESTE au plan du
// site (page en 200). Quand une offre passe en vivier, Google reçoit `URL_UPDATED`
// (il relit la page et retire l'annonce), jamais `URL_DELETED` tant que la page répond 200.
//
// Pour ouvrir un poste, ajouter son slug ici : c'est le seul interrupteur, et il
// est volontairement explicite (pas de déduction depuis le statut « publié »).

/** Slugs des offres réellement ouvertes. Vide par défaut : tout est vivier. */
export const SLUGS_OFFRES_OUVERTES: ReadonlySet<string> = new Set<string>([]);

/** Vrai seulement pour une offre explicitement ouverte. */
export function estOffreExplicitementOuverte(slug: string): boolean {
  return SLUGS_OFFRES_OUVERTES.has(slug);
}

/** Vrai pour une offre en vivier (le défaut). */
export function estOffreVivier(slug: string): boolean {
  return !estOffreExplicitementOuverte(slug);
}
