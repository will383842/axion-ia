/**
 * Où mène « reprendre un rendez-vous » depuis une page d'annulation ou de report.
 *
 * ## Le défaut que ce module ferme (constaté en production, 2026-12)
 *
 * Les écrans d'annulation et de report renvoyaient TOUS vers `/appel`, la
 * réservation du CLIENT. Un apporteur d'affaires qui annulait son échange se
 * retrouvait devant le calendrier du Diagnostic IA : mauvais rendez-vous,
 * mauvais calendrier, et le lien privé de son parcours n'est pas listé sur
 * `/appel`.
 *
 * ## La règle
 *
 * - Un type à lien PRIVÉ (apporteur, salon, formateur, tour) reprend son
 *   parcours : `/appel/<route>`.
 * - Les types publics (diagnostic, échange projet) et les rendez-vous non
 *   classés gardent `/appel`, exactement comme avant.
 *
 * Le segment `route` ne contient rien de personnel : c'est une liste blanche
 * (`choixDeLaRoute`), jamais une valeur recopiée de l'URL.
 */

import {
  choixDeLaRoute,
  choixDuTypeRendezVous,
  configDuChoix,
  type ChoixRendezVous,
} from "./types-reservables";

/** Paramètre de retour : le segment du parcours (`apporteur`), pas une donnée personnelle. */
export const PARAM_PARCOURS = "rdv";

function routePriveeDuChoix(choix: ChoixRendezVous | null): string | null {
  if (!choix) return null;
  const c = configDuChoix(choix);
  return c.public ? null : c.route;
}

/** Le segment privé d'un type classé en base, `null` pour un type public ou non classé. */
export function routePriveeDuType(type: unknown): string | null {
  return routePriveeDuChoix(choixDuTypeRendezVous(type));
}

/** Lecture d'un segment venu de l'URL : liste blanche, `null` si inconnu ou public. */
export function routePriveeDuSegment(segment: unknown): string | null {
  return routePriveeDuChoix(choixDeLaRoute(segment));
}

/** Adresse (sans locale) pour reprendre un rendez-vous de ce parcours. */
export function adresseDeReprise(route: string | null): "/appel" {
  // Seul `/appel` figure dans les `pathnames` typés de next-intl ; `/appel/<route>` est servi par
  // le segment dynamique `[type]` et se résout sans correspondance (préfixe de langue seul). Le
  // type étroit sert uniquement à satisfaire `Link`.
  return (route ? `/appel/${route}` : "/appel") as "/appel";
}

/** Raccourci : l'adresse de reprise d'un type classé en base. */
export function adresseDeRepriseDuType(type: unknown): "/appel" {
  return adresseDeReprise(routePriveeDuType(type));
}
