/**
 * Content Generator — refus d'une saisie de formulaire, en phrase française.
 *
 * Next masque le texte d'une erreur LEVÉE par une Server Action (en production l'écran montre
 * « Minified React error… »). Les écrans de saisie attrapent donc l'erreur côté serveur et la
 * RENVOIENT en `{ ok:false, message }`. Ce module ne contrôle rien : il ne fait que traduire.
 *
 * Fichier SANS "use server" (il exporte des constantes).
 */

import { ZodError } from "zod";

import { MESSAGE_VALEURS_INVALIDES, traduireErreurAction } from "./_roles";

/** Codes d'erreur métier levés par les actions de saisie → phrase française. */
const MESSAGES_SAISIE: Record<string, string> = {
  url_already_added: "Cette adresse de flux est déjà dans la liste.",
  slug_too_short: "L'identifiant (slug) doit faire 2 caractères au minimum.",
  system_prompt_too_short: "Le prompt système est trop court (30 caractères au minimum).",
  user_template_too_short:
    "Le modèle de prompt utilisateur est trop court (5 caractères au minimum).",
  slug_length: "L'identifiant (slug) doit faire entre 2 et 80 caractères.",
  pattern_length_invalid: "L'expression doit faire entre 2 et 200 caractères.",
  monthly_cap_zero_refused:
    "Un plafond à 0 ouvrirait le plafond : désactivez plutôt le fournisseur pour le couper.",
};

/** Champs d'une source RSS → phrase pour une valeur hors bornes. */
export const MESSAGES_CHAMPS_RSS: Record<string, string> = {
  url: "L'adresse du flux est invalide ou dépasse 500 caractères.",
  name: "Le nom doit faire entre 2 et 200 caractères.",
  pollIntervalMin: "L'intervalle doit être un nombre entier compris entre 5 et 1440 minutes.",
  language: "La langue doit faire entre 2 et 5 caractères.",
  tags: "Les tags sont limités à 100, de 80 caractères chacun.",
  verticale: "La verticale choisie n'existe pas.",
};

/**
 * Phrase française pour une erreur levée par une action de saisie.
 * - ZodError : le message d'une règle personnalisée (ex. motif de refus d'adresse) tel quel ;
 *   sinon la phrase du champ fautif (`champs`), sinon « valeurs invalides ».
 * - code métier connu : sa phrase ; le reste passe par `traduireErreurAction`.
 */
export function refusDeSaisie(e: unknown, champs: Record<string, string> = {}): string {
  if (e instanceof ZodError) {
    const premier = e.issues[0];
    if (!premier) return MESSAGE_VALEURS_INVALIDES;
    if (premier.code === "custom" && premier.message) return premier.message;
    const cle = premier.path[0];
    return (typeof cle === "string" ? champs[cle] : undefined) ?? MESSAGE_VALEURS_INVALIDES;
  }
  if (e instanceof Error && MESSAGES_SAISIE[e.message]) return MESSAGES_SAISIE[e.message]!;
  if (e instanceof Error) {
    const somme = /_sum_must_be_100 \(got ([\d.]+)\)/.exec(e.message)?.[1];
    if (somme) return `La somme des poids doit faire 100 (ici : ${Number(somme)}).`;
    const type = /_banned_type:(\w+)/.exec(e.message)?.[1];
    if (type) return `Le type « ${type} » a sa propre chaîne : retirez-le de cette répartition.`;
  }
  return traduireErreurAction(e);
}
