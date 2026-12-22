/**
 * Sélection du chemin : un job passe-t-il par la chaîne éditoriale ? (conception du branchement,
 * § 3.1 et § 3.4 ; lot L2.)
 *
 * Fonctions PURES, sans lecture de la base ni de l'environnement du processus : il est un
 * ARGUMENT (jamais un défaut), pour que l'appelant le passe explicitement et qu'un test puisse
 * prouver qu'éteint, rien d'autre n'est touché.
 *
 * Règle : la chaîne ne démarre que si
 *  1. l'interrupteur général vaut exactement « true » (`" true"`, `"TRUE"`, `"1"` : éteint) ;
 *  2. le job vient du plan 365 (`relectureExigeeParOrigine`) ;
 *  3. TOUS les rôles de la voie sont allumés. Un seul rôle éteint = la chaîne ne démarre pas :
 *     on ne paie pas le brief d'un contenu dont l'étape suivante est fermée d'avance.
 *
 * Éteinte, le comportement est strictement celui d'avant : ces fonctions rendent faux, c'est tout.
 */

import { relectureExigeeParOrigine } from "../../quality/relecture-obligatoire";
import type { RoleChaine } from "../roles/commun";
import { chaineAllumee, roleAllume } from "../roles/interrupteur";

/** Réexportés pour la console du plan 2027 (le contrat des rôles interdit de les importer hors de la chaîne). */
export { PLAFOND_COUT_CONTENU_USD } from "../roles/commun";
export { chaineAllumee, roleAllume };

export type EnvChaine = Readonly<Record<string, string | undefined>>;

/** Voie (a) : génération par l'API. R1 reste hors du chemin d'un contenu (hebdomadaire). */
export const ROLES_VOIE_API: ReadonlyArray<RoleChaine> = [
  "strateg",
  "collecteur",
  "redacteur",
  "expert",
  "verificateur",
  "editeur",
];

/** Voie (b) : relecture d'un article déposé. R3 constitue le dossier de preuves ; R2 n'est pas lancé. */
export const ROLES_VOIE_DEPOT: ReadonlyArray<RoleChaine> = [
  "collecteur",
  "expert",
  "verificateur",
  "editeur",
];

/** Rôle de plus pour la voie dépôt : R4 réécrit les sections corrigées, seulement si c'est permis. */
export const ROLE_REECRITURE_DEPOT: RoleChaine = "redacteur";

/** Tous les rôles de la liste sont allumés (l'interrupteur général est contrôlé par `roleAllume`). */
function tousAllumes(roles: ReadonlyArray<RoleChaine>, env: EnvChaine): boolean {
  return roles.every((r) => roleAllume(r, env));
}

/**
 * Voie API. `inputPayload` est la charge du job de génération : seule la présence de
 * `inputPayload.plan365` (objet) compte comme origine « plan 365 ».
 */
export function chaineDoitTraiter(inputPayload: unknown, env: EnvChaine): boolean {
  if (!chaineAllumee(env)) return false;
  // C24 : l'article test de la console (marque `essaiPlan2027`) passe par la chaîne quand elle est
  // allumée, comme un article du plan. Il ne prend aucune place de la voie API (`produireParChaine`,
  // option `essai`) et reste un brouillon de bout en bout (gardes dans le worker de génération, la
  // boucle qualité, `plan-365/publication-auto.ts`, `chaine/publication-auto.ts` et le worker de publication).
  if (!relectureExigeeParOrigine(inputPayload)) return false;
  return tousAllumes(ROLES_VOIE_API, env);
}

/**
 * Voie dépôt (un article du plan 365 rédigé hors application). Le dépôt est par construction
 * d'origine plan 365. `reecritureAutorisee` (décision du propriétaire : oui, par défaut) ajoute R4
 * aux rôles exigés ; sans réécriture, les corrections sortent en « à relire » et R4 n'est pas requis.
 */
export function chaineDoitTraiterDepot(
  env: EnvChaine,
  options: { readonly reecritureAutorisee?: boolean } = {},
): boolean {
  if (!chaineAllumee(env)) return false;
  const reecriture = options.reecritureAutorisee ?? true;
  const roles = reecriture ? [...ROLES_VOIE_DEPOT, ROLE_REECRITURE_DEPOT] : ROLES_VOIE_DEPOT;
  return tousAllumes(roles, env);
}
