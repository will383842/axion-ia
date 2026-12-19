/**
 * B06 : unicité sémantique (§ 7.2). Le cosinus maximal du brouillon contre tout contenu
 * publié OU en file doit rester sous `cosinusBloque`. Entre `cosinusAlerte` et `cosinusBloque` :
 * le critère passe, avec une alerte « fusion à étudier » dans les preuves.
 * Pas de source = non évalué (§ 3, règle 2) ; un cosinus illisible ne passe jamais.
 */

import type { ReglagesPorte } from "../reglages";
import type { ContenuPorte, ContextePorte, ResultatBrut } from "../types";

/**
 * Types de voisins dont le seuil n'est PAS calibré : ils ne déclenchent qu'une ALERTE, jamais un
 * blocage ni une pénalité. Les questions de FAQ sont courtes, et le seuil 0,85 a été réglé sur des
 * articles : tant qu'il n'est pas mesuré sur la FAQ, bloquer un brouillon sur une question serait
 * un faux positif probable. À retirer d'ici une fois calibré (décision de Will).
 */
export const TYPES_VOISINS_EN_ALERTE_SEULE: ReadonlyArray<string> = ["faq"];

/**
 * Identifiant du voisin factice posé quand la FAQ n'a pas pu être comparée (lecture, lot Voyage ou
 * plafond d'embeddings en échec). Partagé avec `porte-qualite-contexte-reel-io.ts`.
 */
export const ID_FAQ_NON_COMPAREE = "FAQ non comparée";

const fmt = (n: number) => n.toFixed(3).replace(".", ",");

export function evaluerB06(_c: ContenuPorte, x: ContextePorte, r: ReglagesPorte): ResultatBrut {
  const src = x.voisinsSemantiques;
  if (!src) {
    return {
      statut: "non_evalue",
      raison: "Comparaison sémantique non branchée : aucun voisin fourni.",
      preuves: [],
    };
  }
  if (src.etat === "indisponible") {
    return {
      statut: "non_evalue",
      raison: `Comparaison sémantique indisponible : ${src.raison}`,
      preuves: [],
    };
  }
  const illisibles = src.valeur.filter(
    (v) =>
      typeof v.cosinus !== "number" ||
      !Number.isFinite(v.cosinus) ||
      v.cosinus < -1 ||
      v.cosinus > 1,
  );
  if (illisibles.length > 0) {
    return {
      statut: "non_evalue",
      raison: "Cosinus illisible pour au moins un voisin : la comparaison n'est pas fiable.",
      preuves: illisibles.map((v) => `${v.type} ${v.id}`),
    };
  }
  // Le voisin factice « FAQ non comparée » n'est pas un contenu : il ne compte ni dans le tri ni
  // dans les seuils, mais sa ligne est TOUJOURS ajoutée aux preuves (jamais masquée derrière le
  // premier voisin).
  const nonComparee = src.valeur.some((v) => v.type === "faq" && v.id === ID_FAQ_NON_COMPAREE);
  const noteFaq = nonComparee
    ? [`FAQ non comparée : comparaison indisponible (alerte seulement, articles et file comparés)`]
    : [];
  const reels = src.valeur.filter((v) => !(v.type === "faq" && v.id === ID_FAQ_NON_COMPAREE));
  if (reels.length === 0) return { statut: "ok", raison: null, preuves: noteFaq };
  const tries = [...reels].sort((a, b) => b.cosinus - a.cosinus);
  const bloquants = tries.filter((v) => !TYPES_VOISINS_EN_ALERTE_SEULE.includes(v.type));
  const premier = bloquants[0] ?? tries[0]!;
  const ligne = (v: (typeof tries)[number]) =>
    `${v.type} ${v.url ?? v.id} (${v.etat === "en_file" ? "en file" : "publié"}) : ${fmt(v.cosinus)}`;
  if (bloquants.length > 0 && premier.cosinus >= r.cosinusBloque) {
    return {
      statut: "echec",
      raison: `Trop proche d'un contenu existant (cosinus ${fmt(premier.cosinus)}, seuil ${fmt(r.cosinusBloque)}) : fusion, mise à jour ou abandon.`,
      preuves: tries
        .filter((v) => v.cosinus >= r.cosinusBloque)
        .slice(0, 5)
        .map(ligne)
        .concat(noteFaq),
    };
  }
  if (tries[0]!.cosinus >= r.cosinusAlerte) {
    return {
      statut: "ok",
      raison: null,
      preuves: [
        `Alerte « fusion à étudier » (seuil ${fmt(r.cosinusAlerte)}) :`,
        ...tries
          .filter((v) => v.cosinus >= r.cosinusAlerte)
          .slice(0, 5)
          .map(ligne),
        ...noteFaq,
      ],
    };
  }
  return { statut: "ok", raison: null, preuves: [ligne(premier), ...noteFaq] };
}
