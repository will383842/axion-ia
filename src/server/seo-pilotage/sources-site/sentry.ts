/**
 * Erreurs par chemin public sur 7 jours (lot 31) — API Discover de Sentry, lecture SEULE.
 * Jeton : `SENTRY_READ_TOKEN`, avec repli sur `SENTRY_AUTH_TOKEN` tant que le jeton de lecture
 * n'existe pas ; organisation : `SENTRY_ORG_SLUG`, sans valeur par défaut (absente = indisponible) ; hôte : `SENTRY_API_URL` (défaut `https://sentry.io`).
 * Absent, refusé ou injoignable : « indisponible », jamais zéro. Ni jeton ni URL complète ni requête
 * n'en sortent : seuls des chemins (sans paramètres) et des nombres.
 * « Serveur » = événement sans navigateur ; « client » = événement avec navigateur.
 */
import { cheminSeul } from "./referents";
import type { LigneErreursPage, ResultatSentry } from "./types";

type Env = Readonly<Record<string, string | undefined>>;
type Fetcheur = (url: string, init: RequestInit) => Promise<Response>;

/** Une page indexée avec au moins ce nombre d'erreurs en 7 jours donne une alerte. */
export const SEUIL_ERREURS_REPETEES = 5;
export const PAGES_MAX_SENTRY = 100;
const DELAI_MS = 8_000;

interface Brute {
  url?: unknown;
  "count()"?: unknown;
}

/** Lignes `{ url, "count()" }` → cumul par chemin (les paramètres sont retirés avant de regrouper). */
export function cumulerParChemin(rows: unknown): Map<string, number> {
  const m = new Map<string, number>();
  const liste = Array.isArray(rows) ? (rows as Brute[]) : [];
  for (const l of liste) {
    const chemin = typeof l?.url === "string" ? cheminSeul(l.url) : null;
    const n = typeof l?.["count()"] === "number" ? (l["count()"] as number) : 0;
    if (chemin && n > 0) m.set(chemin, (m.get(chemin) ?? 0) + n);
  }
  return m;
}

export function fusionner(
  serveur: ReadonlyMap<string, number>,
  client: ReadonlyMap<string, number>,
  indexes: ReadonlySet<string>,
): { pages: LigneErreursPage[]; alertes: string[] } {
  const chemins = new Set([...serveur.keys(), ...client.keys()]);
  const pages = [...chemins]
    .map((chemin) => ({
      chemin,
      serveur: serveur.get(chemin) ?? 0,
      client: client.get(chemin) ?? 0,
    }))
    .sort((a, b) => b.serveur + b.client - (a.serveur + a.client))
    .slice(0, PAGES_MAX_SENTRY);
  const alertes = pages
    .filter((p) => indexes.has(p.chemin) && p.serveur + p.client >= SEUIL_ERREURS_REPETEES)
    .map((p) => p.chemin);
  return { pages, alertes };
}

export async function lireSentry(
  indexes: ReadonlySet<string>,
  env: Env = process.env,
  appel: Fetcheur = (u, i) => fetch(u, i),
): Promise<ResultatSentry> {
  const jeton = (env["SENTRY_READ_TOKEN"] || env["SENTRY_AUTH_TOKEN"])?.trim();
  if (!jeton) return { statut: "indisponible", raison: "sentry_non_configure" };
  const orgBrute = env["SENTRY_ORG_SLUG"]?.trim();
  if (!orgBrute) return { statut: "indisponible", raison: "organisation_non_configuree" };
  const hote = (env["SENTRY_API_URL"] ?? "https://sentry.io").replace(/\/+$/, "");
  const org = encodeURIComponent(orgBrute);
  const lire = async (filtre: string): Promise<unknown> => {
    const q = new URLSearchParams({
      statsPeriod: "7d",
      dataset: "errors",
      per_page: "100",
      sort: "-count()",
      query: `event.type:error ${filtre}`,
    });
    q.append("field", "url");
    q.append("field", "count()");
    const res = await appel(`${hote}/api/0/organizations/${org}/events/?${q.toString()}`, {
      headers: { authorization: `Bearer ${jeton}` },
      signal: AbortSignal.timeout(DELAI_MS),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`http_${res.status}`);
    return ((await res.json()) as { data?: unknown }).data ?? [];
  };
  try {
    const [serveur, client] = await Promise.all([
      lire("!has:browser.name"),
      lire("has:browser.name"),
    ]);
    const f = fusionner(cumulerParChemin(serveur), cumulerParChemin(client), indexes);
    return { statut: "ok", ...f };
  } catch {
    return { statut: "indisponible", raison: "sentry_injoignable" };
  }
}
