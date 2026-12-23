// Dates affichées d'un avis (lot L2). Fichier PUR.
//  - date de l'EXPÉRIENCE : mois et année (on stocke le 1er du mois, D111-17) ;
//  - date de PUBLICATION : la première, jamais réécrite (`premierePublicationAt`).

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

export function libelleMoisExperience(d: Date): string {
  return `${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function libelleDatePublication(d: Date): string {
  const jour = d.getUTCDate();
  return `${jour === 1 ? "1er" : jour} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Date de publication à montrer : première publication, sinon publication, sinon création. */
export function datePublicationAffichee(r: {
  premierePublicationAt?: Date | null;
  publishedAt?: Date | null;
  createdAt: Date;
}): Date {
  return r.premierePublicationAt ?? r.publishedAt ?? r.createdAt;
}

/**
 * Champs à écrire à la publication : `publishedAt` devient la date de mise à jour,
 * `premierePublicationAt` n'est posée qu'une fois.
 */
export function donneesPublication(
  courant: { premierePublicationAt?: Date | null },
  now: Date,
): { publishedAt: Date; premierePublicationAt: Date } {
  return { publishedAt: now, premierePublicationAt: courant.premierePublicationAt ?? now };
}
