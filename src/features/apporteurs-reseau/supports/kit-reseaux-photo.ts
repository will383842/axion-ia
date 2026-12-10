// Quels visuels du kit exigent la photo publique de la personne ? Même règle que `exigePhoto` (rendu du kit,
// non importable ici : il tire satori et les polices). Un test d'alignement garde les deux d'accord.
// Sans photo, la route PNG répond 404 : l'écran ne doit donc PAS proposer de lien pour ces visuels.
export function visuelExigePhoto(gabarit: string): boolean {
  return (
    gabarit !== "gbp-logo" && !/^instagram-a-la-une-(secteurs|journee|avis|contact)$/.test(gabarit)
  );
}
