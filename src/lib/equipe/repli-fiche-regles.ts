/**
 * Règles pures du renvoi d'une fiche de collaborateur vers le formulaire d'Axion-IA.com.
 * Aucun accès à la base ni à `next/*` : importable partout, testable seul.
 *
 * Jamais de 404 sous `/fr/equipe/<slug>` : un client est renvoyé côté serveur vers le formulaire.
 * Un seul code pour toute fiche non servie : 307. Le code ne laisse rien deviner de l'état de la personne,
 * et un 307 n'est pas gardé sans limite si la personne revient.
 */
export const DEPUIS_REPLI = "relais-equipe";
export const ANCRE_FORMULAIRE = "formulaire";
export const CIBLE_REPLI = `/fr/contact?depuis=${DEPUIS_REPLI}#${ANCRE_FORMULAIRE}`;

/** Renvoi d'un formulaire de page encore active (interrupteur de la sous-page éteint). */
export function cibleContactActif(slug: string): string {
  return `/fr/contact?depuis=equipe-${slug}#${ANCRE_FORMULAIRE}`;
}

const FORME_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_MAX = 120;

/** Un slug de vraie page : minuscules, chiffres, tirets, 120 caractères au plus. */
export function slugBienForme(slug: string): boolean {
  return slug.length > 0 && slug.length <= SLUG_MAX && FORME_SLUG.test(slug);
}
