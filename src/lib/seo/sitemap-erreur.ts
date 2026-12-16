/**
 * Erreur « la base est injoignable » levée par les sitemaps DB-aware en mode
 * strict (lot 9 audit blog 2026-10-24).
 *
 * Pourquoi : quand la lecture des articles échoue, le builder retombait sur une
 * liste vide, et le Route Handler répondait 200 avec un plan sans articles, mis
 * en cache 10 min par le CDN. Google lit alors « le blog a disparu ». Avec cette
 * erreur, la route répond 503 + Retry-After, que Google traite comme un incident
 * temporaire et ne retient pas.
 *
 * Module volontairement minuscule et sans import : il est partagé par
 * `app/sitemap.ts`, `server/exporters/knowledge-sitemap.ts` et les routes.
 */
export class SitemapDbIndisponibleError extends Error {
  constructor(source: string) {
    super(`[sitemap] base indisponible pour « ${source} »`);
    this.name = "SitemapDbIndisponibleError";
  }
}

/** Corps XML valide mais vide : accompagne la réponse 503 (jamais mis en cache). */
export function reponseSitemap503(): Response {
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n`,
    {
      status: 503,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Retry-After": "300",
        "Cache-Control": "no-store",
      },
    },
  );
}

const CODES_PANNE_BASE = new Set([
  "P1001",
  "P1002",
  "P1008",
  "P1012",
  "P1017",
  "P2021",
  "P2024",
  "P2037",
]);
const CODES_RESEAU = new Set(["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT"]);

/**
 * `true` seulement pour une PANNE de base (injoignable, table absente, délai dépassé, trop de connexions) ;
 * une erreur de requête ordinaire (bug de code, donnée inattendue) n'en est pas une et
 * doit remonter telle quelle. Liste unique : `knowledge-sitemap.ts` l'utilise aussi (pas de copie locale).
 */
export function estPanneBase(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === "PrismaClientInitializationError") return true;
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" && (CODES_PANNE_BASE.has(code) || CODES_RESEAU.has(code));
}
