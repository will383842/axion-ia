// « Mes entreprises en cours » : MÊME règle que l'ancien accueil (`_vues/VueAccueil.tsx`, « Entreprises
// suivies ») : tout ce qui n'est pas terminé, c'est-à-dire ni expiré, ni terminé, ni non disponible (la PR 3435 :
// les terminées sortent des « en cours »). Fonction pure : la règle n'est écrite qu'ici côté V10.
import type { EtatDeclaration } from "@/features/apporteurs-reseau/declaration-libelles";

const NOMBRE_AFFICHE = 3;

export function estEnCours(etat: EtatDeclaration): boolean {
  return etat !== "expiree" && etat !== "terminee" && etat !== "non_disponible";
}

/** Les trois dernières déclarations encore en cours, dans l'ordre reçu (le plus récent d'abord). */
export function dernieresEnCours<T extends { etat: EtatDeclaration }>(
  declarations: readonly T[],
): T[] {
  return declarations.filter((d) => estEnCours(d.etat)).slice(0, NOMBRE_AFFICHE);
}
