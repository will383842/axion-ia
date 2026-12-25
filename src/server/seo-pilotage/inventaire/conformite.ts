/**
 * Conformité d'une adresse de l'inventaire (V2-4) : le code Google (`dernierCode`, canonique, cf.
 * `motifs/codes.ts`) est-il celui qu'on attend (`etatAttendu`) ? PUR, partagé par l'inspection hors liste
 * (K4, stratification) et la lecture unique de l'inventaire (K6, « écarts ») : UNE seule définition.
 *
 * Une adresse jamais inspectée (code nul) ou « à classer » n'est NI conforme NI en écart : on ne sait pas.
 */
import type { EtatAttendu } from "./familles";

/** Codes de motif de Google qui confirment chaque état attendu. */
export const CODES_CONFORMES: Readonly<Record<EtatAttendu, readonly string[]>> = {
  indexable: ["indexe"],
  redirection: ["redirection"],
  noindex_voulu: ["noindex"],
  // Interdite à l'exploration, une adresse que Google ne connaît pas est exactement ce qu'on veut.
  bloquee_voulue: ["robots_txt", "inconnue_google"],
  canonique_ailleurs: ["canonique_ok", "doublon_canonique_google"],
  introuvable_voulue: ["introuvable_404"],
  a_classer: [],
};

/**
 * Codes admis en plus pour UNE famille.
 * - Markdown d'une page fermée : 404 depuis le 08/12/2026, `noindex` avant ; Google peut encore donner
 *   l'ancienne réponse, les deux la tiennent hors de l'index.
 * - Page fermée : certaines le sont aussi par robots.txt (démonstrations, données personnelles).
 * - Page privée : sans connexion ou sans jeton, elle redirige ou répond 404.
 */
const CODES_CONFORMES_FAMILLE: Readonly<Record<string, readonly string[]>> = {
  markdown_ferme: ["noindex"],
  page_fermee: ["robots_txt"],
  page_privee: ["robots_txt", "redirection", "introuvable_404"],
};

/** Google n'a pas encore lu l'adresse : il ne confirme rien et ne contredit rien. */
const PAS_ENCORE_LUE: readonly string[] = ["detecte_non_indexe", "inconnue_google"];

export function estConforme(
  etatAttendu: string,
  dernierCode: string | null,
  famille?: string,
): boolean {
  if (dernierCode === null) return false;
  const codes = (CODES_CONFORMES as Readonly<Record<string, readonly string[]>>)[etatAttendu];
  if (codes === undefined) return false;
  return (
    codes.includes(dernierCode) ||
    (famille !== undefined && (CODES_CONFORMES_FAMILLE[famille] ?? []).includes(dernierCode))
  );
}

/**
 * Attente : Google n'a pas encore choisi la page. « Explorée, non indexée » n'est une attente que pour une
 * page À INDEXER : sur une adresse fermée ou redirigée, Google a lu un contenu qu'il n'aurait pas dû voir.
 */
export function estEnAttente(
  etatAttendu: string,
  dernierCode: string | null,
  famille?: string,
): boolean {
  if (dernierCode === null || etatAttendu === "a_classer") return false;
  if (!(etatAttendu in CODES_CONFORMES)) return false;
  if (estConforme(etatAttendu, dernierCode, famille)) return false;
  return (
    PAS_ENCORE_LUE.includes(dernierCode) ||
    (etatAttendu === "indexable" && dernierCode === "explore_non_indexe")
  );
}

/** Écart : Google a répondu, on savait ce qu'on attendait, et il dit le contraire (ni conforme, ni attente). */
export function estEcart(
  etatAttendu: string,
  dernierCode: string | null,
  famille?: string,
): boolean {
  if (dernierCode === null || etatAttendu === "a_classer") return false;
  if (!(etatAttendu in CODES_CONFORMES)) return false;
  if (estEnAttente(etatAttendu, dernierCode, famille)) return false;
  return !estConforme(etatAttendu, dernierCode, famille);
}

/**
 * La page est-elle VOULUE dans l'index ? Deux relevés quotidiens la disent : l'inventaire (`etatAttendu`)
 * et la route (`SiteRoute.isIndexable`). Un seul « non » suffit ; ni l'un ni l'autre ne dit « oui » : non.
 */
export function estVoulueDansIndex(
  etatAttendu: string | null | undefined,
  isIndexable: boolean | null | undefined,
): boolean {
  if (isIndexable === false) return false;
  if (etatAttendu == null || etatAttendu === "a_classer") return isIndexable === true;
  return etatAttendu === "indexable";
}
