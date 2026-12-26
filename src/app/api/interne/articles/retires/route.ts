/**
 * `GET /api/interne/articles/retires` — adresses des articles de blog retirés, lues par le proxy pour
 * répondre 410.
 *
 * PUBLIQUE en lecture : une adresse retirée était publique. Cache court (1 min) pour qu'un article
 * remis en ligne sorte vite de la liste. Base injoignable → 500, le proxy garde sa dernière liste.
 * Jamais indexée (`robots.ts` interdit `/api/`).
 */
import { adressesArticlesRetires } from "@/server/content-gen/articles-retires";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const adresses = await adressesArticlesRetires();
  return new Response(adresses.length > 0 ? `${adresses.join("\n")}\n` : "", {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=60",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
