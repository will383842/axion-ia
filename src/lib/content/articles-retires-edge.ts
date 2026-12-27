/**
 * 410 DES ARTICLES DE BLOG RETIRÉS, côté proxy. Aucun accès à la base ici (le proxy est Edge) : la
 * liste vient de `/api/interne/articles/retires`.
 *
 * Réponse AUTONOME (comme `lib/videos/retirees-edge.ts`) : la page Next n'est pas rendue et la
 * réponse n'est jamais mise en cache, pour qu'un article remis en ligne ne garde ni 410 ni `noindex`.
 *
 * La liste est relue en ARRIÈRE-PLAN : aucune visite n'attend cette lecture. Toute page passant par
 * le proxy la relance (au plus une fois par minute), pour qu'elle soit déjà là quand un article
 * retiré est demandé. Tant qu'aucune liste n'a été lue, ou si la dernière a plus de 5 minutes : on
 * laisse passer (la page répond alors 200 `noindex`, comme sans ce module).
 *
 * Aucun import à effet.
 */
import { decoderSlugUrl } from "@/lib/slug";

const RE_PAGE_ARTICLE = /^\/fr\/blog\/([^/]+)\/?$/;
const RE_LIGNE = /^blog\/[^/\s]+$/;

export const TTL_MS = 60 * 1000;
/** Au-delà, la liste n'est plus appliquée : une remise en ligne ne reste pas bloquée par une panne. */
export const AGE_MAX_MS = 5 * 60 * 1000;
const REESSAI_MS = 30 * 1000;
const DELAI_MS = 5_000;

const VIDE: ReadonlySet<string> = new Set();
let adresses = VIDE;
let lueLe = 0;
let prochaine = 0;
let enVol = false;

export function reinitialiserArticlesRetires(): void {
  adresses = VIDE;
  lueLe = 0;
  prochaine = 0;
  enVol = false;
}

export interface DepsArticlesRetires {
  readonly fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
  readonly origine?: string;
  readonly maintenant?: () => number;
}

async function relire(deps: DepsArticlesRetires, t: number): Promise<void> {
  try {
    const origine = deps.origine ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
    const r = await (deps.fetchImpl ?? fetch)(`${origine}/api/interne/articles/retires`, {
      signal: AbortSignal.timeout(DELAI_MS),
      cache: "no-store",
    });
    if (r.status !== 200) throw new Error(`http ${r.status}`);
    const lignes = (await r.text()).split("\n").filter((l) => l.trim() !== "");
    // Une page d'erreur servie en 200 ne doit pas remplacer la liste.
    if (!lignes.every((l) => RE_LIGNE.test(l))) throw new Error("liste illisible");
    adresses = new Set(lignes);
    lueLe = t;
    prochaine = t + TTL_MS;
  } catch {
    prochaine = t + REESSAI_MS;
  } finally {
    enVol = false;
  }
}

const PAGE_410 = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Ressource retirée</title>
<style>body{margin:0;background:#faf8f3;color:#2a2520;font-family:Manrope,system-ui,sans-serif;line-height:1.6}main{max-width:36rem;margin:0 auto;padding:4rem 1.5rem}a{color:#b23f16}</style>
</head>
<body>
<main>
<h1>Ressource retirée</h1>
<p>Cet article n'est plus disponible.</p>
<p><a href="/fr/blog">Voir le blog</a></p>
<p><a href="/fr">Retour à l'accueil</a></p>
</main>
</body>
</html>
`;

/** Page `410` si l'adresse est celle d'un article retiré, sinon la réponse reçue. N'attend jamais. */
export function marquerArticleRetire<R extends Response>(
  pathname: string,
  methode: string,
  reponse: R,
  deps: DepsArticlesRetires = {},
): R | Response {
  if ((methode !== "GET" && methode !== "HEAD") || reponse.status !== 200) return reponse;
  const t = (deps.maintenant ?? Date.now)();
  if (!enVol && t >= prochaine) {
    enVol = true;
    void relire(deps, t);
  }
  const m = RE_PAGE_ARTICLE.exec(pathname);
  if (!m || adresses.size === 0 || t - lueLe > AGE_MAX_MS) return reponse;
  if (!adresses.has(`blog/${decoderSlugUrl(m[1]!)}`)) return reponse;
  return new Response(methode === "HEAD" ? null : PAGE_410, {
    status: 410,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
