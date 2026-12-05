/**
 * Journée IA : le prix comprend le déplacement (CGV art. 47.5, version du 5 décembre 2026).
 * Un devis NEUF de Journée IA ne porte donc aucune ligne de frais de déplacement.
 *
 * Module PUR. Il ne touche pas aux devis déjà enregistrés ou signés : il ne sert qu'à REFUSER
 * l'enregistrement d'un devis dont la case « Journée IA » est cochée et qui porte une telle ligne.
 */

/** Frais de déplacement, de transport, de trajet, kilométriques, d'hébergement ou de repas. */
const LIGNE_DE_FRAIS =
  /(?:frais|indemnit[ée]s?)\s+(?:de |d['’]|des |kilom[ée]triques)?\s*(?:d[ée]placements?|transports?|trajets?|voyages?|h[ée]bergements?|repas|s[ée]jours?|kilom[ée]triques?)|\bd[ée]placements?\b|\bfrais\s+km\b/i;

export const MSG_JOURNEE_IA_SANS_DEPLACEMENT =
  "Le prix de la Journée IA comprend le déplacement : retirez la ligne de frais de déplacement du devis (CGV art. 47.5).";

/** « déplacement(s) compris / inclus » : le déplacement est dans le prix de la journée, ce n'est pas un frais en plus. */
const DEPLACEMENT_COMPRIS =
  /\bd[ée]placements?\s+(?:est\s+|sont\s+)?(?:compris|inclus)(?:es?|s)?\b/gi;

export function ligneEstUnFraisDeDeplacement(designation: string): boolean {
  return LIGNE_DE_FRAIS.test(designation.replace(DEPLACEMENT_COMPRIS, " "));
}

/** Message d'erreur si une ligne est un frais de déplacement, `null` sinon. */
export function refusFraisJourneeIa(lignes: ReadonlyArray<{ designation: string }>): string | null {
  return lignes.some((l) => ligneEstUnFraisDeDeplacement(l.designation))
    ? MSG_JOURNEE_IA_SANS_DEPLACEMENT
    : null;
}
