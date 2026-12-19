/**
 * Empreinte du CODE d'un collaborateur du questionnaire pré-audit (parcours V8).
 *
 * Le code (`membre`) ouvre le questionnaire de la personne : il ne doit jamais être recopié en clair
 * sur sa fiche. La personne créée sur la fiche porte seulement cette empreinte, qui permet de la
 * retrouver quand elle demande son effacement PAR SON CODE (`eraseQuestionnairePreauditMembre`).
 * Module PUR (aucun accès base) : lu par le module des contacts et par l'effacement.
 */

import { createHash } from "node:crypto";

/** 64 caractères hexadécimaux. Le préfixe sépare cette empreinte de toute autre empreinte du dépôt. */
export function empreinteCodeMembre(code: string): string {
  return createHash("sha256").update(`preaudit-membre:${code.trim()}`).digest("hex");
}
