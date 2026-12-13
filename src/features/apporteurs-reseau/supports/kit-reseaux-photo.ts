// Quels visuels du kit exigent la photo publique de la personne ? Même règle que `exigePhoto` (rendu du kit,
// non importable ici : il tire satori et les polices). Un test d'alignement garde les deux d'accord.
// Seuls les visuels dont la photo EST le visuel (Google) l'exigent : partout ailleurs, sans photo, l'arche et le
// rond des photos de profil montrent le monogramme de l'initiale (jamais un faux visage).
export function visuelExigePhoto(gabarit: string): boolean {
  return visuelExigeVraiePhoto(gabarit);
}

/**
 * Visuels dont la photo RÉELLE est tout le visuel (Google Business : couverture et photo d'équipe, plein cadre). Un
 * monogramme n'y a pas sa place : le kit « sans page » ne les propose pas.
 */
export function visuelExigeVraiePhoto(gabarit: string): boolean {
  return gabarit === "gbp-couverture" || gabarit === "gbp-photo";
}
