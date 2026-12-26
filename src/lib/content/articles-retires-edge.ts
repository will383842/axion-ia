/**
 * 410 DES ARTICLES ET ACTUALITÉS RETIRÉS, côté proxy.
 *
 * La page « Ressource retirée » reste rendue telle quelle : on ne change que le code HTTP (Next
 * garde le statut posé par le proxy, y compris sur une page servie par l'ISR). Le proxy est Edge,
 * sans Prisma : la liste vient de `/api/interne/articles/retires`, gardée 1 min en mémoire (même
 * principe que les vidéos, `lib/videos/retirees-edge.ts`).
 *
 * REPLI : liste injoignable → on laisse passer (200 `noindex`, comme avant).
 *
 * Aucun import à effet : ce module tourne en Edge.
 */
import { decoderSlugUrl } from "@/lib/slug";

const RE_PAGE_ARTICLE = /^\/fr\/(blog|actualites)\/([^/]+)\/?$/;

const TTL_MS = 60 * 1000;
const REESSAI_MS = 30 * 1000;
const DELAI_MS = 2000;

let etat = { jusqua: 0, adresses: new Set<string>() };
let enVol: Promise<void> | null = null;

export function reinitialiserArticlesRetires(): void {
  etat = { jusqua: 0, adresses: new Set() };
  enVol = null;
}

export interface DepsArticlesRetires {
  fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
  origine?: string;
  maintenant?: () => number;
}

async function interroger(deps: Required<DepsArticlesRetires>): Promise<void> {
  const t = deps.maintenant();
  try {
    const r = await deps.fetchImpl(`${deps.origine}/api/interne/articles/retires`, {
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (!r.ok) throw new Error(`http ${r.status}`);
    const lignes = (await r.text()).split("\n").map((l) => l.trim());
    etat = { jusqua: t + TTL_MS, adresses: new Set(lignes.filter(Boolean)) };
  } catch {
    etat = { jusqua: t + REESSAI_MS, adresses: etat.adresses };
  }
}

/** Rend la même page en `410` si l'adresse est retirée, sinon la réponse reçue, inchangée. */
export async function marquerArticleRetire<R extends Response>(
  pathname: string,
  methode: string,
  reponse: R,
  deps: DepsArticlesRetires = {},
): Promise<R | Response> {
  const m = RE_PAGE_ARTICLE.exec(pathname);
  if (!m || (methode !== "GET" && methode !== "HEAD") || reponse.status !== 200) return reponse;
  const complets: Required<DepsArticlesRetires> = {
    fetchImpl: deps.fetchImpl ?? ((url, init) => fetch(url, init)),
    origine: deps.origine ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com",
    maintenant: deps.maintenant ?? (() => Date.now()),
  };
  if (complets.maintenant() >= etat.jusqua) {
    enVol ??= interroger(complets).finally(() => {
      enVol = null;
    });
    await enVol;
  }
  if (!etat.adresses.has(`${m[1]}/${decoderSlugUrl(m[2]!)}`)) return reponse;
  return new Response(reponse.body, { status: 410, headers: reponse.headers });
}
