// IMP-22 : lecture du « Montant viré » saisi en console. Calcul en entiers (jamais de flottant).
// Partagé par le formulaire (confort) et l'action serveur (qui fait foi).

/** « 500 », « 500,00 », « 500.5 », « 1 234,56 € » → centimes ; null si vide, négatif ou > 2 décimales. */
export function parseMontantCents(saisie: string): number | null {
  const s = saisie.replace(/[\s\u00a0\u202f€]/g, "");
  const m = /^(\d{1,9})(?:[,.](\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const entier = Number(m[1]);
  const centimes = m[2] ? Number(m[2].padEnd(2, "0")) : 0;
  return entier * 100 + centimes;
}
