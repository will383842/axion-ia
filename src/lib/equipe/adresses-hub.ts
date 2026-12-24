/**
 * Adresses des hubs par type, sans dépendance vers les lecteurs de fiches (aucun cycle d'import).
 * Rien n'importe `server-only` ni `next/*`.
 */

/**
 * Anciennes adresses de hub (changement forcé d'un `hub_slug` déjà publié), sans migration :
 * `SiteSetting` `{ "adresses": { "<ancienne>": "<slug du type>" } }`. L'ancienne adresse répond 301
 * vers l'adresse ACTUELLE du type (une chaîne de changements ne fait jamais deux sauts).
 */
export const CLE_ANCIENNES_ADRESSES_HUB = "equipe.hubs_par_type.anciennes_adresses";

/** Lit la table des anciennes adresses ; tout ce qui n'est pas lisible = aucune. */
export function anciennesAdressesDepuisValeur(value: unknown): Record<string, string> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return {};
  const a = (value as { adresses?: unknown }).adresses;
  if (a === null || typeof a !== "object" || Array.isArray(a)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(a as Record<string, unknown>)) {
    if (typeof v === "string" && v !== "") out[k] = v;
  }
  return out;
}
