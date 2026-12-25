/**
 * Règles pures du renvoi d'une fiche de collaborateur vers le formulaire d'Axion-IA.com.
 * Aucun accès à la base ni à `next/*` : importable partout, testable seul.
 *
 * Une adresse jamais en ligne répond 404. Une adresse qui a été en ligne, même retirée, éteinte, déplacée ou
 * effacée, renvoie côté serveur vers le formulaire, avec un seul code : 307. Il ne laisse rien deviner du motif du
 * retrait, et n'est pas gardé sans limite si la personne revient.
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
