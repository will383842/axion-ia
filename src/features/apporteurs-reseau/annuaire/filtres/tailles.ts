/**
 * Les quatre tailles proposées, vers les tranches d'effectif de l'INSEE. « toutes » n'envoie rien :
 * les entreprises sans taille connue (`NN`) restent visibles. Dès qu'une taille est choisie, elles
 * ne le sont plus, ni celles sans salarié (`00`).
 */
export const TAILLES = {
  "tres-petite": ["01", "02", "03"], // 1 à 9 personnes
  petite: ["11", "12"], // 10 à 49
  moyenne: ["21", "22", "31"], // 50 à 249
  grande: ["32", "41", "42", "51", "52", "53"], // 250 et plus
} as const satisfies Record<string, readonly string[]>;

export type Taille = keyof typeof TAILLES | "toutes";

/** `null` : valeur hors de la liste. Liste vide : aucun filtre. */
export function tranchesDeLaTaille(taille: unknown): string[] | null {
  if (taille === "toutes") return [];
  if (typeof taille !== "string" || !Object.hasOwn(TAILLES, taille)) return null;
  return [...TAILLES[taille as keyof typeof TAILLES]];
}
