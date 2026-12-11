// Aide de test : retire la règle de remboursement (GARANTIE_PHRASE) d'un texte rendu, sans tenir compte des
// espaces insécables (le rendu les normalise parfois). Sert aux gardes « aucun € » : le seul montant admis sur
// une page est le seuil de cette règle, dite mot pour mot.
import { GARANTIE_PHRASE } from "@/content/journee-ia-commun";

const BLANCS = /[\s  ]+/g;

export function sansRegleRemboursement(texte: string): string {
  return texte.replace(BLANCS, " ").replace(GARANTIE_PHRASE.replace(BLANCS, " "), "");
}
