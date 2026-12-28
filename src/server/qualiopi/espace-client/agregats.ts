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

/**
 * Un résultat parfait dirait la réponse de CHACUN, quel que soit l'effectif. Les valeurs figées s'arrêtent donc
 * à ces bornes (les CHECK de la table disent les mêmes), et l'écran écrit « 95 % ou plus ».
 */
export const BORNES_PRESENCE_PCT = [5, 95] as const;
/** Note sur 5, en dixièmes. */
export const BORNES_SATISFACTION_DIXIEMES = [12, 48] as const;

/** Une ligne de `espace_client_restitutions` : publiée une fois, jamais recalculée. `null` = masqué. */
export interface LigneFigee {
  readonly clientId: string;
  readonly presencePct: number | null;
  readonly presenceEffectif: number | null;
  readonly satisfactionDixiemes: number | null;
  readonly satisfactionEffectif: number | null;
  readonly publieLe: Date;
}

export interface MesureFigee {
  /** Personnes mesurées. Sert au second contrôle du seuil, à l'écran ; n'est jamais affiché. */
  readonly effectif: number;
  readonly valeur: number;
}

export interface PresenceRestituee {
  readonly phrase: string;
  /** Pourcentage entier et figé ; `null` s'il est masqué, ou pas encore publié. */
  readonly taux: MesureFigee | null;
}

const mesure = (valeur: number | null, effectif: number | null): MesureFigee | null =>
  valeur === null || effectif === null || effectif < SEUIL_AGREGAT ? null : { valeur, effectif };

/** `null` tant que la session n'est pas réalisée. Aucun calcul : le taux ne vient que de la ligne figée. */
export function restituerPresence(
  statutSession: string,
  ligne: LigneFigee | null,
): PresenceRestituee | null {
  if (statutSession !== "realisee") return null;
  return {
    phrase: PHRASE_FORMATION_REALISEE,
    taux: ligne && mesure(ligne.presencePct, ligne.presenceEffectif),
  };
}

/** Sur 5. `undefined` : pas encore publiée, rien ne se dit. `null` : publiée, mais masquée sous le seuil. */
export function restituerSatisfaction(
  statutSession: string,
  ligne: LigneFigee | null,
): MesureFigee | null | undefined {
  if (statutSession !== "realisee" || ligne === null) return undefined;
  const dixiemes = mesure(ligne.satisfactionDixiemes, ligne.satisfactionEffectif);
  return dixiemes && { ...dixiemes, valeur: dixiemes.valeur / 10 };
}
