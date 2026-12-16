/**
 * Lecture d'un seuil de score saisi dans un formulaire de masse (0 à 100).
 *
 * 🔴 Les actions « Approuver / Rejeter en masse » faisaient `Number(formData.get(...) ?? 75)` :
 * un champ VIDE donne `Number("") === 0` (le `?? 75` ne couvre que l'absence du champ), donc
 * « score ≥ 0 » approuvait les 20 premières fiches quelle que soit leur note ; une valeur hors
 * bornes faisait lever la validation Zod, d'où une page d'erreur au lieu d'un refus lisible.
 *
 * Rend `null` pour tout ce qui n'est pas un nombre de 0 à 100 : l'appelant ne fait alors RIEN.
 */
export function lireScoreSaisi(valeur: FormDataEntryValue | null | undefined): number | null {
  if (typeof valeur !== "string") return null;
  const texte = valeur.trim().replace(",", ".");
  if (texte === "") return null;
  const n = Number(texte);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return n;
}

/**
 * Nombre saisi dans un formulaire de réglages ; champ vide ou illisible → `repli` (la valeur en
 * vigueur), jamais 0. `Number("")` vaut 0 : un champ « max d'actualités par jour » laissé vide
 * mettait silencieusement les actualités en pause (0 = pause), un seuil de plagiat vide le coupait.
 */
export function lireNombreSaisi(
  valeur: FormDataEntryValue | null | undefined,
  repli: number,
): number {
  if (typeof valeur !== "string") return repli;
  const texte = valeur.trim().replace(",", ".");
  if (texte === "") return repli;
  const n = Number(texte);
  return Number.isFinite(n) ? n : repli;
}
