/**
 * Plages d'adresses officielles des robots de Google et de Bing (listes JSON publiques), P-obs-1.
 *
 * Cache en mémoire : relues après 24 h ; si la relecture échoue, la dernière liste connue sert
 * encore jusqu'à 7 jours. Au-delà, ou sans liste, `null` : on ne vérifie rien (jamais un faux « 0 »).
 *
 * Listes reçues du réseau, donc contrôlées : adresses fixes sans redirection, taille bornée, et une
 * seule plage illisible ou trop large fait refuser la liste (« /0 » validerait tous les imitateurs).
 */
import { dansLaPlage } from "../adaptateur/axion-lib-client-ip-core";
import type { RobotMoteur } from "./robots";

export const URL_PLAGES: Readonly<Record<RobotMoteur, string>> = {
  googlebot: "https://developers.google.com/static/crawling/ipranges/common-crawlers.json",
  bingbot: "https://www.bing.com/toolbox/bingbot.json",
};

export type PlagesRobots = Readonly<Record<RobotMoteur, readonly string[]>>;

const FRAICHEUR_MS = 24 * 3_600_000;
const PERIME_MS = 7 * 86_400_000;
const DELAI_MS = 10_000;
/** Octets lus au plus par liste (les vraies font quelques dizaines de Ko). */
export const TAILLE_MAX_LISTE = 1_000_000;
/** Plage la plus large admise : au-delà, la liste n'est plus celle d'un robot. */
const LONGUEUR_MIN = { v4: 16, v6: 32 } as const;

let cache: { readonly lueLe: number; readonly plages: PlagesRobots } | null = null;

export function oublierPlages(): void {
  cache = null;
}

/** Lit le corps sans jamais garder plus de `TAILLE_MAX_LISTE` octets ; au-delà, abandonne. */
async function lireCorpsBorne(res: Response): Promise<string> {
  const lecteur = res.body?.getReader();
  if (!lecteur) throw new Error("liste vide");
  const morceaux: Uint8Array[] = [];
  let taille = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    taille += value.byteLength;
    if (taille > TAILLE_MAX_LISTE) {
      await lecteur.cancel().catch(() => undefined);
      throw new Error("liste trop lourde");
    }
    morceaux.push(value);
  }
  return Buffer.concat(morceaux).toString("utf8");
}

function plageAdmise(plage: unknown): plage is string {
  if (typeof plage !== "string") return false;
  const m = /^([0-9a-f.:]+)\/(\d{1,3})$/i.exec(plage);
  if (!m?.[1]) return false;
  const min = m[1].includes(":") ? LONGUEUR_MIN.v6 : LONGUEUR_MIN.v4;
  // `dansLaPlage` est faux si l'adresse ou la longueur sont illisibles.
  return Number(m[2]) >= min && dansLaPlage(m[1], plage);
}

async function lireListe(url: string, fetchFn: typeof fetch): Promise<string[]> {
  const res = await fetchFn(url, {
    signal: AbortSignal.timeout(DELAI_MS),
    cache: "no-store",
    redirect: "error",
  });
  if (!res.ok) throw new Error("liste indisponible");
  const json = JSON.parse(await lireCorpsBorne(res)) as { prefixes?: unknown };
  const prefixes = Array.isArray(json.prefixes) ? json.prefixes : [];
  const plages = prefixes.map(
    (p: { ipv4Prefix?: unknown; ipv6Prefix?: unknown } | null) => p?.ipv4Prefix ?? p?.ipv6Prefix,
  );
  if (plages.length === 0 || !plages.every(plageAdmise)) throw new Error("liste invalide");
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

export function estAdresseLisible(ip: string): boolean {
  return dansLaPlage(ip, "0.0.0.0/0") || dansLaPlage(ip, "::/0");
}
