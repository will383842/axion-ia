/**
 * Challenges d'apporteurs — ce que CHAQUE niveau ajoute. Module pur.
 *
 * Les niveaux sont publiés en totaux (« en tout »). Les écrans qui disent l'ajout le lisent ici : aucun
 * ne refait la soustraction. Aucun calcul de prime ne passe par ce module.
 */
export interface LigneDeNiveau {
  seuil: number;
  /** Ce niveau moins le précédent ; le premier : son montant. */
  ajoutHtCents: number;
  totalHtCents: number;
}

/** `paliers` : du plus bas au plus haut, montants en totaux, comme ils sont publiés. */
export function lignesDesNiveaux2027(
  paliers: readonly { seuil: number; montantHtCents: number }[],
): LigneDeNiveau[] {
  return paliers.map((p, i) => ({
    seuil: p.seuil,
    ajoutHtCents: p.montantHtCents - (paliers[i - 1]?.montantHtCents ?? 0),
    totalHtCents: p.montantHtCents,
  }));
}

const NIVEAUX_MINIMUM = 5;

/** Chaque vente a son niveau (seuils 1, 2, 3… sans trou, au moins cinq) : l'ajout par vente se lit. */
export function ventesSansTrou(paliers: readonly { seuil: number }[]): boolean {
  return paliers.length >= NIVEAUX_MINIMUM && paliers.every((p, i) => p.seuil === i + 1);
}
