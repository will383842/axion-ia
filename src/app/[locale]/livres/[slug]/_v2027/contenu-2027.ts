/**
 * Libellés de la fiche livre v2027 (interface seulement). Tout le contenu du livre vient de `@/content/livres` :
 * aucun fait, aucun chiffre n'est écrit ici.
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

export const LIBELLES = {
  surtitre: "Livre",
  aParaitre: "À paraître",
  enVente: "En vente",
  extrait: "Lire un extrait",
  amazon: "Voir le livre sur Amazon",
  pasEnVente: "Cet ouvrage n'est pas encore en vente. Sa date de parution sera annoncée ici.",
  ficheAuteur: "fiche auteur",
  contenu: { avant: "Ce que contient ce ", accent: "livre" } satisfies TexteAccent,
  suite: "Lire la suite du résumé",
  auteur: { avant: "À propos de l'", accent: "auteur" } satisfies TexteAccent,
  voirAuteur: "Voir la fiche de l’auteur",
  categories: "Catégories",
  colophon: "Le livre en bref",
  retour: "Tous les livres",
  marquePage: "Extrait",
  appel: { avant: "Un second dans ", accent: "votre", apres: " équipe ?" } satisfies TexteAccent,
  appelTexte: "Un échange pour voir ce que l’IA peut vous faire gagner, partout en France.",
} as const;

/** Coupe « Titre long, et sa suite » en deux pour poser l'accent sur la fin ; sans virgule, pas d'accent. */
export function titreExtrait(titre: string): TexteAccent {
  const i = titre.indexOf(",");
  if (i < 0) return titre;
  return { avant: `${titre.slice(0, i + 1)} `, accent: titre.slice(i + 1).trim() };
}
