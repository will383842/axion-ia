// Fiche locale par département (LOCAL-1, 1.4) : trouver la clé qui appartient au compte A, et elle seule.
//
// `anthropic-keys.ts` ajoute TOUJOURS les autres clés en secours : l'ordre ne garantit donc pas le compte A.
// On le PROUVE : sonde `GET /v1/models` avec chaque clé, et on garde la première dont l'en-tête de réponse
// `anthropic-organization-id` commence par `ANTHROPIC_ORG_COMPTE_A` (identifiant complet ou préfixe de 8
// caractères au moins). Aucune concordance, en-tête absent ou variable absente = aucun appel facturable.
//
// On mémorise seulement l'INDEX de la clé (10 min). Ni la clé ni l'identifiant ne sont jamais journalisés.
// `anthropic-keys.ts` n'est pas modifié (lecture seule).

import { listerCles, type EnvCles } from "@/server/content-gen/providers/anthropic-keys";

export const VARIABLE_COMPTE_A = "ANTHROPIC_ORG_COMPTE_A";
export const LONGUEUR_MIN_PREFIXE = 8;
export const DUREE_MEMOIRE_MS = 10 * 60 * 1000;
export const DELAI_SONDE_MS = 10_000;
const URL_MODELES = "https://api.anthropic.com/v1/models?limit=1";
const VERSION_API = "2023-06-01";
export const EN_TETE_ORGANISATION = "anthropic-organization-id";

export type MotifCompteA = "compte_a_non_configure" | "compte_a_introuvable";

export type CleCompteA =
  { ok: true; index: 1 | 2 | 3; cle: string } | { ok: false; motif: MotifCompteA };

export interface DependancesCompteA {
  env?: Readonly<Record<string, string | undefined>>;
  fetch?: typeof fetch;
  maintenant?: () => number;
}

let memoire: { index: 1 | 2 | 3; jusqua: number } | null = null;

/** Vide la mémoire du processus (tests). */
export function viderMemoireCompteA(): void {
  memoire = null;
}

/** Préfixe configuré, nettoyé ; `null` s'il est absent ou trop court. */
export function prefixeCompteA(env: Readonly<Record<string, string | undefined>>): string | null {
  const brut = env[VARIABLE_COMPTE_A]?.trim().toLowerCase();
  return brut && brut.length >= LONGUEUR_MIN_PREFIXE ? brut : null;
}

async function sonder(cle: string, f: typeof fetch): Promise<string | null> {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), DELAI_SONDE_MS);
  try {
    const r = await f(URL_MODELES, {
      method: "GET",
      headers: { "x-api-key": cle, "anthropic-version": VERSION_API },
      signal: controleur.signal,
    });
    // Seul l'en-tête compte : une clé refusée (401) ne porte pas de preuve d'appartenance.
    if (!r.ok) return null;
    return r.headers.get(EN_TETE_ORGANISATION)?.trim().toLowerCase() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(minuteur);
  }
}

/** La clé du compte A, prouvée par l'en-tête d'organisation ; sinon un motif. Ne lève jamais. */
export async function trouverCleCompteA(deps: DependancesCompteA = {}): Promise<CleCompteA> {
  const env = deps.env ?? process.env;
  const f = deps.fetch ?? fetch;
  const maintenant = deps.maintenant ?? Date.now;

  const prefixe = prefixeCompteA(env);
  if (prefixe === null) return { ok: false, motif: "compte_a_non_configure" };

  const cles = listerCles(env as EnvCles, "content_gen");

  if (memoire && memoire.jusqua > maintenant()) {
    const m = cles.find((c) => c.index === memoire!.index);
    if (m) return { ok: true, index: m.index, cle: m.cle };
    memoire = null;
  }

  for (const c of cles) {
    const org = await sonder(c.cle, f);
    if (org !== null && org.startsWith(prefixe)) {
      memoire = { index: c.index, jusqua: maintenant() + DUREE_MEMOIRE_MS };
      return { ok: true, index: c.index, cle: c.cle };
    }
  }
  return { ok: false, motif: "compte_a_introuvable" };
}

/** Vrai si l'en-tête d'organisation d'une réponse correspond au compte A configuré. */
export function organisationEstCompteA(
  enTete: string | null | undefined,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const prefixe = prefixeCompteA(env);
  const org = enTete?.trim().toLowerCase();
  return prefixe !== null && !!org && org.startsWith(prefixe);
}
