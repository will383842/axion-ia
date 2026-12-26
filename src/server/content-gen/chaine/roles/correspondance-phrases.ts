/** Correspondance d'une phrase de l'article et d'une affirmation du vérificateur. Module pur. */
import { normaliserTitre } from "./structure-hn";

/** Sous cette longueur (texte normalisé), une affirmation ne désigne aucune phrase avec certitude. */
export const LONGUEUR_MIN_AFFIRMATION = 15;

export const correspond = (phrase: string, affirmation: string) => {
  const a = normaliserTitre(phrase);
  const b = normaliserTitre(affirmation);
  if (b.length < LONGUEUR_MIN_AFFIRMATION) return false;
  // Pas de sur-ensemble : une affirmation géante ne « couvre » pas toutes les phrases.
  const [court, long] = a.length <= b.length ? [a, b] : [b, a];
  return long.includes(court) && long.length <= court.length * 1.6 + 20;
};
