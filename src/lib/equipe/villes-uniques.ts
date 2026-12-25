/**
 * Dédoublonnage des villes desservies d'une fiche (module PUR) : deux écritures du même nom
 * (« Saint-Étienne » / « saint etienne ») ne comptent qu'une fois ; la PREMIÈRE écriture et l'ordre sont gardés.
 */

/** Clé de comparaison : sans casse, sans accents, tirets et apostrophes ramenés à l'espace. */
export function cleVille(nom: string): string {
  return nom
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-'’\s]+/g, " ")
    .trim();
}

/**
 * Retire les doublons de `villes` (par `nom`). `dejaVues` : noms déjà affichés dans une autre liste de la même
 * fiche, à ne pas répéter.
 */
export function villesUniques<T extends { nom: string }>(
  villes: ReadonlyArray<T>,
  dejaVues: ReadonlyArray<{ nom: string }> = [],
): T[] {
  const vues = new Set(dejaVues.map((v) => cleVille(v.nom)));
  const sortie: T[] = [];
  for (const v of villes) {
    const cle = cleVille(v.nom);
    if (cle === "" || vues.has(cle)) continue;
    vues.add(cle);
    sortie.push(v);
  }
  return sortie;
}
