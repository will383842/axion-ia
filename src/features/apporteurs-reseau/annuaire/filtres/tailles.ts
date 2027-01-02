/**
 * Les quatre tailles proposées, vers les tranches d'effectif de l'INSEE. « toutes » n'envoie rien.
 * « Très petite » compte aussi les entreprises sans salarié : `00`, et `NN` (non employeuse, ou présumée
 * telle faute de données). Un artisan seul n'est donc jamais oublié.
 */
export const TAILLES = {
  "tres-petite": ["NN", "00", "01", "02", "03"], // moins de 10 salariés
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
