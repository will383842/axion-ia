/**
 * C7a — page et canal d'ARRIVÉE du visiteur (plan prospects, lot C7a).
 *
 * Ce qu'on garde, et seulement après « Accepter » : le chemin public de la page où le visiteur a
 * accepté (`pa`), un canal en un mot (`ca` : google, bing, ia, direct, autre) et le jour (`le`).
 * Jamais l'adresse complète du référent : le navigateur n'envoie que l'HÔTE, le serveur le
 * réduit encore à un canal et ne garde pas l'hôte.
 *
 * ÉTEINT par défaut : sans `PROSPECTS_ARRIVEE_ENABLED="true"` exact, ni cookie, ni écriture.
 */
export interface Arrivee {
  /** Chemin public de la page d'arrivée. */
  readonly pa: string;
  /** Canal : google | bing | ia | direct | autre. */
  readonly ca: string;
  /** Jour du premier contact, AAAA-MM-JJ. */
  readonly le: string;
}

export const DUREE_ARRIVEE_JOURS = 30;
export const PA_MAX = 300;

export function arriveeActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["PROSPECTS_ARRIVEE_ENABLED"] === "true";
}

/** Lettres, chiffres, `-`, `_`, `.` et `/` : rien qui puisse porter une adresse ou un nom propre encodé. */
const FORME_CHEMIN = /^\/(?:[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\/?)?$/;

/** Un chemin public de forme stricte, ou `null`. Aucune réécriture : une valeur douteuse tombe. */
export function normaliserCheminArrivee(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  if (valeur.length === 0 || valeur.length >= PA_MAX + 1) return null;
  if (!FORME_CHEMIN.test(valeur)) return null;
  if (valeur.split("/").includes("..")) return null;
  if (valeur === "/api" || valeur.startsWith("/api/")) return null;
  if (/^\/(?:fr|en)\/api(?:\/|$)/.test(valeur)) return null;
  return valeur;
}

const FORME_HOTE = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/;

/** L'hôte seul d'un référent (adresse complète ou hôte nu), en minuscules ; `null` si illisible. */
export function hoteSeul(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  const s = valeur.trim();
  if (s.length === 0 || s.length > 300) return null;
  let hote = s;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      if (u.protocol !== "https:" && u.protocol !== "http:") return null;
      hote = u.hostname;
    } catch {
      return null;
    }
  }
  hote = hote.toLowerCase();
  return FORME_HOTE.test(hote) ? hote : null;
}
