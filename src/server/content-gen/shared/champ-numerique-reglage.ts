/**
 * Lecture d'un champ numérique d'un formulaire de réglages.
 * Règle : un champ VIDE ne vaut jamais 0 (ni « tout approuver ») : la valeur actuelle est gardée.
 * Une saisie hors bornes ou non numérique renvoie un message clair en français.
 */
export type LectureChamp =
  { readonly ok: true; readonly valeur: number } | { readonly ok: false; readonly message: string };

export function lireChampNumerique(
  brut: unknown,
  opts: { libelle: string; min: number; max: number; entier?: boolean; actuelle: number },
): LectureChamp {
  const t = typeof brut === "string" ? brut.trim().replace(",", ".") : "";
  if (t === "") return { ok: true, valeur: opts.actuelle };
  const n = Number(t);
  if (!Number.isFinite(n)) {
    return { ok: false, message: `${opts.libelle} : saisissez un nombre.` };
  }
  if (opts.entier && !Number.isInteger(n)) {
    return { ok: false, message: `${opts.libelle} : saisissez un nombre entier.` };
  }
  if (n < opts.min || n > opts.max) {
    return {
      ok: false,
      message: `${opts.libelle} : la valeur doit être entre ${opts.min} et ${opts.max}.`,
    };
  }
  return { ok: true, valeur: n };
}

/** Champ vide ou absent : la valeur en vigueur ; sinon le nombre saisi, validé ensuite par l'action. */
export function nombreSaisi(brut: unknown, actuelle: number): number {
  const t = typeof brut === "string" ? brut.trim().replace(",", ".") : "";
  return t === "" ? actuelle : Number(t);
}
