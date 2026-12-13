// Aide de test : retire la règle de remboursement (GARANTIE_PHRASE) d'un texte rendu, sans tenir compte des
// espaces insécables (le rendu les normalise parfois). Sert aux gardes « aucun € » : le seul montant admis sur
// une page est le seuil de cette règle, dite mot pour mot.
// Le reste du texte n'est PAS normalisé : un prix écrit avec une espace insécable y reste identique à celui que
// les tests retirent ensuite par `split(prix)`.
import { GARANTIE_PHRASE } from "@/content/journee-ia-commun";

const BLANC = "[\\s\\u00a0\\u202f]+";
const BLANCS = /[\s  ]+/g;

const MOTIF_REGLE = new RegExp(
  GARANTIE_PHRASE.replace(BLANCS, " ")
    .split(" ")
    .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(BLANC),
);

export function sansRegleRemboursement(texte: string): string {
  return texte.replace(MOTIF_REGLE, "");
}
