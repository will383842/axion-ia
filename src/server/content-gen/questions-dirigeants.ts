/**
 * Vraies questions de dirigeants : prix, coût, durée, par où commencer, choix d'outil.
 *
 * Le tri du sélecteur de mots-clés les place avant un terme neutre du même groupe
 * (jamais avant la rotation par groupe, pour ne pas vider un seul thème).
 */
import { normaliserRequete } from "./strategie/carte-requetes";

/** Expressions (sans accents ni ponctuation) qui marquent une question de dirigeant. */
const EXPRESSIONS = [
  "prix",
  "tarif",
  "cout",
  "combien",
  "temps",
  "duree",
  "par ou commencer",
  "comment",
  "quel outil",
  "quels outils",
] as const;

/**
 * Motif Postgres (`~*`) transmis comme PARAMÈTRE, jamais concaténé dans le SQL.
 * Les accents usuels sont listés car la colonne `term` n'est pas désaccentuée.
 */
export const MOTIF_QUESTION_DIRIGEANT_SQL =
  "\\m(prix|tarifs?|co[uû]ts?|combien|temps|dur[ée]e|par o[uù] commencer|comment|quels? outils?)\\M";

/** Vrai si le terme ressemble à une vraie question de dirigeant. */
export function estQuestionDirigeant(terme: string): boolean {
  const sansAccent = terme
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const habillee = ` ${sansAccent} `;
  return EXPRESSIONS.some((e) => habillee.includes(` ${e} `) || habillee.includes(` ${e}s `));
}

export { normaliserRequete };
