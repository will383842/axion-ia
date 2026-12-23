// Point d'affichage unique des grilles tarifaires par taille des pages de ville.
//
// Le public visé est TPE / PME (et structures associatives ou publiques). Les
// blocs « ETI » et « Grande entreprise » restent dans les fichiers de
// `copy/*.ts` (non réécrits) mais ne doivent plus s'afficher : on les écarte
// ici, à la lecture, avant tout rendu.

/** Forme minimale d'une ligne de grille (sous-ensemble de `VilleServiceCopyLocale["pricing"]`). */
interface LigneTaille {
  readonly sizeLabel: string;
}

/**
 * Libellés de taille retirés de l'affichage, comparés sur la racine du libellé
 * (avant toute précision entre parenthèses), sans casse ni accents.
 */
const TAILLES_NON_AFFICHEES: ReadonlySet<string> = new Set([
  "eti",
  "grande entreprise",
  "grand groupe",
  "grands groupes",
  "ge",
  "mid-cap",
  "midcap",
  "large enterprise",
  "large company",
  "large corporation",
]);

function racine(sizeLabel: string): string {
  return sizeLabel
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\(.*$/u, "")
    .trim()
    .toLowerCase();
}

/** Vrai si la ligne de taille doit rester affichée. */
export function tailleEstAffichee(sizeLabel: string): boolean {
  return !TAILLES_NON_AFFICHEES.has(racine(sizeLabel));
}

/** Retire les lignes ETI / Grande entreprise (et variantes). Pure : ne modifie pas l'entrée. */
export function filtrerTarifsParTailleAffichee<T extends LigneTaille>(
  lignes: ReadonlyArray<T>,
): T[] {
  return lignes.filter((ligne) => tailleEstAffichee(ligne.sizeLabel));
}
