/**
 * Espace client : aucun chiffre sous 5 personnes (ADR 0044, ADR 0086, Q2). PUR.
 *
 * Sur 1 à 4 personnes, une moyenne EST la réponse de chacune. Le seuil porte sur les valeurs
 * réellement moyennées : 5 inscrits dont un seul mesuré donneraient sa présence à lui.
 */

export const SEUIL_AGREGAT = 5;

export const PHRASE_EFFECTIF_INSUFFISANT = "Effectif insuffisant pour restituer sans identifier.";

export const PHRASE_FORMATION_REALISEE = "Formation réalisée";

export type Agregat =
  { readonly publiable: true; readonly moyenne: number } | { readonly publiable: false };

export function moyenneAgregee(valeurs: readonly (number | null)[]): Agregat {
  const mesurees = valeurs.filter((v): v is number => v !== null);
  if (mesurees.length < SEUIL_AGREGAT) return { publiable: false };
  return { publiable: true, moyenne: mesurees.reduce((s, v) => s + v, 0) / mesurees.length };
}

export interface PresenceRestituee {
  readonly phrase: string;
  /** Pourcentage entier, ou `null` sous le seuil. */
  readonly tauxPct: number | null;
}

/** `null` tant que la session n'est pas réalisée : un taux qui bouge se lit par différence. */
export function restituerPresence(
  statutSession: string,
  tauxDesInscritsVisibles: readonly (number | null)[],
): PresenceRestituee | null {
  if (statutSession !== "realisee") return null;
  const agregat = moyenneAgregee(tauxDesInscritsVisibles);
  return {
    phrase: PHRASE_FORMATION_REALISEE,
    tauxPct: agregat.publiable ? Math.round(agregat.moyenne) : null,
  };
}
