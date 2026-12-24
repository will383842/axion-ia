/**
 * Redirections 301 validées à l'écran (K10), côté PROXY. Aucun accès à la base ici.
 *
 * Éteint (`SEO_REDIRECTIONS_ENABLED` différent de `true`) : rend `null` tout de suite, aucun appel.
 * Allumé : la liste est en mémoire, bornée, relue en ARRIÈRE-PLAN toutes les 5 minutes au plus par un
 * `fetch` de `/api/interne/redirections`. Aucune visite n'attend cette lecture ; tant qu'elle n'est pas
 * arrivée (démarrage), aucune redirection. Lecture en échec ou réponse incomprise : l'ANCIENNE liste
 * reste appliquée, 15 minutes au plus après sa lecture, et un nouvel essai part 30 secondes plus tard.
 */
import {
  couplePermis,
  MAX_REDIRECTIONS,
  redirectionsSeoActives,
  sansChaine,
  type RedirectionServie,
} from "./redirections-regles";

export const TTL_MS = 5 * 60 * 1000;
/** Au-delà, la liste n'est plus appliquée : une redirection annulée ne survit pas à une lecture bloquée. */
export const AGE_MAX_MS = 15 * 60 * 1000;
const REESSAI_MS = 30 * 1000;
const DELAI_MS = 5_000;
const CORPS_MAX = 2_100_000;
const RE_BLOG = /^\/(?:(fr|en)\/)?blog\/([^/]+)\/?$/;

const VIDE: ReadonlyMap<string, string> = new Map();
let liste = VIDE;
let lueLe = 0;
let prochaine = 0;
let enVol = false;

export function reinitialiserRedirectionsSeo(): void {
  liste = VIDE;
  lueLe = 0;
  prochaine = 0;
  enVol = false;
}

export interface DepsRedirectionsSeo {
  readonly fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
  readonly origine?: string;
  readonly maintenant?: () => number;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

function analyser(corps: string): ReadonlyMap<string, string> {
  const lignes: RedirectionServie[] = [];
  const brutes = corps.split("\n").filter((l) => l.trim() !== "");
  // Une page d'erreur servie en 200 n'est pas une liste vide : elle ne doit pas effacer l'ancienne.
  if (brutes.some((l) => !l.startsWith("/") || !l.includes("\t")))
    throw new Error("liste illisible");
  for (const l of brutes) {
    if (lignes.length >= MAX_REDIRECTIONS) break;
    const [source = "", cible = ""] = l.trim().split("\t");
    if (couplePermis(source, cible)) lignes.push({ source, cible });
  }
  return new Map(sansChaine(lignes).map((l) => [l.source, l.cible]));
}

async function relire(deps: DepsRedirectionsSeo, t: number): Promise<void> {
  try {
    const origine = deps.origine ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
    const r = await (deps.fetchImpl ?? fetch)(`${origine}/api/interne/redirections`, {
      signal: AbortSignal.timeout(DELAI_MS),
      cache: "no-store",
    });
    const corps = r.status === 200 ? await r.text() : null;
    if (corps === null || corps.length > CORPS_MAX) throw new Error("liste illisible");
    liste = analyser(corps);
    lueLe = t;
    prochaine = t + TTL_MS;
  } catch {
    prochaine = t + REESSAI_MS;
  } finally {
    enVol = false;
  }
}

/** Adresse d'arrivée d'une redirection validée, ou `null` (laisser passer). Ne lève jamais, n'attend jamais. */
export function cibleRedirectionSeo(
  pathname: string,
  methode: string,
  anglaisEteint: boolean,
  deps: DepsRedirectionsSeo = {},
): string | null {
  if (!redirectionsSeoActives(deps.env)) return null;
  const t = (deps.maintenant ?? Date.now)();
  if (!enVol && t >= prochaine) {
    enVol = true;
    void relire(deps, t);
  }
  if (liste.size === 0 || t - lueLe > AGE_MAX_MS) return null;
  if (methode !== "GET" && methode !== "HEAD") return null;
  // `/blog/x` et `/en/blog/x` (anglais éteint) mènent à `/fr/blog/x` : un seul saut, droit à l'arrivée.
  const m = RE_BLOG.exec(pathname);
  if (!m || (m[1] === "en" && !anglaisEteint)) return null;
  return liste.get(`/fr/blog/${m[2]}`) ?? null;
}
