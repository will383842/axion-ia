/**
 * Plages d'adresses officielles des robots de Google et de Bing (listes JSON publiques), P-obs-1.
 *
 * Cache en mémoire : relues après 24 h ; si la relecture échoue, la dernière liste connue sert
 * encore jusqu'à 7 jours. Au-delà, ou sans liste, `null` : on ne vérifie rien (jamais un faux « 0 »).
 */
import { dansLaPlage } from "../../../lib/client-ip-core";
import type { RobotMoteur } from "./robots";

export const URL_PLAGES: Readonly<Record<RobotMoteur, string>> = {
  googlebot: "https://developers.google.com/static/crawling/ipranges/common-crawlers.json",
  bingbot: "https://www.bing.com/toolbox/bingbot.json",
};

export type PlagesRobots = Readonly<Record<RobotMoteur, readonly string[]>>;

const FRAICHEUR_MS = 24 * 3_600_000;
const PERIME_MS = 7 * 86_400_000;
const DELAI_MS = 10_000;

let cache: { readonly lueLe: number; readonly plages: PlagesRobots } | null = null;

export function oublierPlages(): void {
  cache = null;
}

async function lireListe(url: string, fetchFn: typeof fetch): Promise<string[]> {
  const res = await fetchFn(url, { signal: AbortSignal.timeout(DELAI_MS), cache: "no-store" });
  if (!res.ok) throw new Error("liste indisponible");
  const json = (await res.json()) as { prefixes?: unknown };
  const prefixes = Array.isArray(json.prefixes) ? json.prefixes : [];
  const plages = prefixes.flatMap((p: { ipv4Prefix?: unknown; ipv6Prefix?: unknown } | null) => {
    const v = p?.ipv4Prefix ?? p?.ipv6Prefix;
    return typeof v === "string" ? [v] : [];
  });
  if (plages.length === 0) throw new Error("liste vide");
  return plages;
}

export async function lirePlagesOfficielles(
  fetchFn: typeof fetch,
  maintenant: Date,
): Promise<PlagesRobots | null> {
  const t = maintenant.getTime();
  if (cache && t - cache.lueLe < FRAICHEUR_MS) return cache.plages;
  try {
    const [googlebot, bingbot] = await Promise.all([
      lireListe(URL_PLAGES.googlebot, fetchFn),
      lireListe(URL_PLAGES.bingbot, fetchFn),
    ]);
    cache = { lueLe: t, plages: { googlebot, bingbot } };
    return cache.plages;
  } catch {
    return cache && t - cache.lueLe < PERIME_MS ? cache.plages : null;
  }
}

export function estAdresseOfficielle(
  robot: RobotMoteur,
  ip: string,
  plages: PlagesRobots,
): boolean {
  return plages[robot].some((plage) => dansLaPlage(ip, plage));
}
