/**
 * Défaut 8 : laisser partir sans relecture un titre 2027 écrit par la NOUVELLE chaîne.
 *
 * Réglage de console `publicationAutoChaine` (configuration `policies`, JSON existant, aucune
 * migration). ÉTEINT par défaut, seul le booléen `true` allume : éteint, tout article de la chaîne reste
 * à relire, comme avant.
 *
 * Allumé, il ne lève QUE la marque posée à la rédaction, et seulement quand la chaîne a écrit
 * `sansReserve: true` : aucun défaut de fond, aucun doute ni avis noté, tous les contrôles évalués. Un
 * article d'avant ce champ n'a pas cette preuve : il reste à relire. Les autres conditions demeurent
 * (relecture levée, plan allumé, preuve des faits, porte rejouée). Module PUR.
 */

import { marqueRelectureObligatoire } from "./marque-relecture";

export interface PolitiquesChaineAuto {
  readonly publicationAutoChaine?: boolean | undefined;
}

export function publicationAutoChaineActive(politiques: unknown): boolean {
  return (
    typeof politiques === "object" &&
    politiques !== null &&
    (politiques as Record<string, unknown>)["publicationAutoChaine"] === true
  );
}

/** Vrai si la sortie vient de la nouvelle chaîne (même avec un objet `chaine` abîmé). */
export function sortieDeLaChaine(sortie: unknown): boolean {
  return typeof sortie === "object" && sortie !== null && "chaine" in sortie;
}

/** Preuve écrite par la chaîne. Tout doute sur sa forme vaut « non ». */
export function chaineSansReserve(sortie: unknown): boolean {
  if (typeof sortie !== "object" || sortie === null) return false;
  const c = (sortie as { chaine?: unknown }).chaine;
  if (typeof c !== "object" || c === null || Array.isArray(c)) return false;
  const { issue, sansReserve, corrections } = c as Record<string, unknown>;
  return (
    issue === "a_relire" &&
    sansReserve === true &&
    (corrections === undefined || (Array.isArray(corrections) && corrections.length === 0))
  );
}

/** Une personne doit-elle relire cet article à cause de la marque de la chaîne ? */
export function relectureChaineExigee(sortie: unknown, politiques: unknown): boolean {
  if (!marqueRelectureObligatoire(sortie)) return false;
  return !(publicationAutoChaineActive(politiques) && chaineSansReserve(sortie));
}
