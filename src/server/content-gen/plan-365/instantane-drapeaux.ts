/**
 * Plan 2027 : instantané daté des drapeaux du WORKER, lu par l'écran de la console.
 *
 * Les drapeaux du plan (CONTENT_PLAN_365, _PUBLICATION_AUTO, _PAR_JOUR et les interrupteurs de la
 * chaîne) ne sont posés que sur le conteneur WORKER (`coolify-drapeau.yml`) : le site ne les voit
 * pas. À chaque passage du plan — même plan éteint —, le worker écrit ici ce qu'il voit, et l'écran
 * le relit. Module PUR : aucune base. Jamais de secret : uniquement des états « true » / « false »
 * et le nombre par jour. Un instantané absent, illisible ou trop vieux vaut « serveur inconnu »,
 * JAMAIS « éteint ».
 */

import { ENV_PLAFOND_VERIFICATION } from "../providers/blog-claude-plafonds";

export const CLE_INSTANTANE_DRAPEAUX_PLAN_2027 = "plan_2027_drapeaux_worker";

/** Le passage du plan a lieu toutes les 15 minutes : au-delà de trois passages manqués, on ne sait plus. */
export const INSTANTANE_VALIDITE_MS = 45 * 60_000;

const ENV_PAR_JOUR = "CONTENT_PLAN_365_PAR_JOUR";

/** Drapeaux booléens recopiés (état utile : « true » exact ou non). */
export const DRAPEAUX_BOOLEENS_INSTANTANE: ReadonlyArray<string> = [
  "CONTENT_PLAN_365",
  "CONTENT_PLAN_365_PUBLICATION_AUTO",
  "CONTENT_PLAN_365_ETALEMENT",
  ENV_PLAFOND_VERIFICATION,
  "CONTENT_CHAINE_EDITORIALE",
  "CONTENT_CHAINE_ROLE_STRATEG",
  "CONTENT_CHAINE_ROLE_COLLECTEUR",
  "CONTENT_CHAINE_ROLE_REDACTEUR",
  "CONTENT_CHAINE_ROLE_EXPERT",
  "CONTENT_CHAINE_ROLE_VERIFICATEUR",
  "CONTENT_CHAINE_ROLE_EDITEUR",
];

export const DRAPEAUX_INSTANTANE: ReadonlyArray<string> = [
  ...DRAPEAUX_BOOLEENS_INSTANTANE,
  ENV_PAR_JOUR,
];

export interface InstantaneDrapeaux {
  readonly ecritLe: string;
  readonly drapeaux: Readonly<Record<string, string>>;
}

type Env = Readonly<Record<string, string | undefined>>;

/** Ce que le worker écrit. Une valeur non reconnue pour le nombre par jour est notée « invalide » (jamais recopiée). */
export function construireInstantane(env: Env, maintenant: Date): InstantaneDrapeaux {
  const drapeaux: Record<string, string> = {};
  for (const cle of DRAPEAUX_BOOLEENS_INSTANTANE) {
    drapeaux[cle] = env[cle] === "true" ? "true" : "false";
  }
  const pj = env[ENV_PAR_JOUR];
  if (pj !== undefined && pj.trim() !== "") {
    drapeaux[ENV_PAR_JOUR] = /^\d{1,6}$/.test(pj.trim()) ? pj.trim() : "invalide";
  }
  return { ecritLe: maintenant.toISOString(), drapeaux };
}

export type LectureInstantane =
  | { readonly connu: true; readonly ecritLe: string; readonly env: Record<string, string> }
  | { readonly connu: false; readonly raison: "absent" | "illisible" | "trop_vieux" };

export function lireInstantane(brut: unknown, maintenant: Date): LectureInstantane {
  if (brut === null || brut === undefined) return { connu: false, raison: "absent" };
  if (typeof brut !== "object" || Array.isArray(brut)) return { connu: false, raison: "illisible" };
  const o = brut as Record<string, unknown>;
  const ecritLe = o["ecritLe"];
  const d = o["drapeaux"];
  if (typeof ecritLe !== "string" || typeof d !== "object" || d === null || Array.isArray(d)) {
    return { connu: false, raison: "illisible" };
  }
  const t = Date.parse(ecritLe);
  if (!Number.isFinite(t)) return { connu: false, raison: "illisible" };
  // Une date dans le futur (horloge) n'est pas une preuve de fraîcheur.
  const age = maintenant.getTime() - t;
  if (age < -60_000 || age > INSTANTANE_VALIDITE_MS) return { connu: false, raison: "trop_vieux" };
  const env: Record<string, string> = {};
  for (const cle of DRAPEAUX_INSTANTANE) {
    const v = (d as Record<string, unknown>)[cle];
    if (typeof v === "string") env[cle] = v;
  }
  return { connu: true, ecritLe, env };
}

/** Env de l'écran : l'environnement du site, dont les drapeaux du worker sont remplacés par l'instantané (ou retirés s'il est inconnu). */
export function envAvecInstantane(
  env: Env,
  lecture: LectureInstantane,
): Record<string, string | undefined> {
  const sortie: Record<string, string | undefined> = { ...env };
  for (const cle of DRAPEAUX_INSTANTANE) delete sortie[cle];
  if (lecture.connu) Object.assign(sortie, lecture.env);
  return sortie;
}
