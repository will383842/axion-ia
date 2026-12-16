/**
 * Rattrapage G7 : les fiches d'apporteurs enregistrées AVANT la règle « ville seulement, jamais de
 * coordonnées précises » gardent leurs anciennes coordonnées. Fonction PURE, sans accès base.
 *
 * Règle identique à `resoudreLieu` (création et modification) :
 *  - « Afficher ma ville » coché → centre de la commune, arrondi à 2 décimales ;
 *  - sinon → centre du département (moyenne de ses villes), arrondi à 2 décimales ;
 *  - ville inconnue → fiche laissée inchangée (jamais de coordonnées inventées).
 * Idempotente : une fiche déjà arrondie rend `changer: false`.
 */
export interface Point {
  latitude: number | null;
  longitude: number | null;
}

export interface EntreeArrondi {
  /** Coordonnées actuellement en base. */
  actuel: Point;
  afficherVille: boolean;
  /** Centre de la commune (table City), ou null si la ville est inconnue. */
  ville: { latitude: number; longitude: number } | null;
  /** Centre du département (moyenne des villes), ou null s'il est inconnu. */
  departement: { latitude: number; longitude: number } | null;
}

export type ResultatArrondi =
  { changer: false } | { changer: true; latitude: number; longitude: number };

export const arrondi2 = (n: number): number => Math.round(n * 100) / 100;

export function arrondirCoordonnees(e: EntreeArrondi): ResultatArrondi {
  const centre = e.afficherVille ? e.ville : e.ville ? e.departement : null;
  if (!centre) return { changer: false };
  const latitude = arrondi2(centre.latitude);
  const longitude = arrondi2(centre.longitude);
  if (e.actuel.latitude === latitude && e.actuel.longitude === longitude) return { changer: false };
  return { changer: true, latitude, longitude };
}
