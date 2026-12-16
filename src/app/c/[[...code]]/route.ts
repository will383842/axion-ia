// Lien stable du QR de la carte de visite d'un apporteur — /c/<code> → 302.
//
// Le QR imprimé encode toujours la même adresse ; la cible se décide AU SCAN : la page publique de l'apporteur
// si elle est en ligne, sinon l'accueil. Toute adresse (`/c`, `/c/x`, `/c/x/y`) passe par cette route : jamais de 404.
//
// SEO : redirection SERVEUR 302 (jamais 301/308 : la cible change), `Cache-Control: private, no-store`,
// `X-Robots-Tag: noindex`, hors sitemap, SANS `Disallow` dans robots.txt, aucun paramètre de suivi, aucun lien
// vers `/c/` depuis le site.
//
// ⚠️ Route racine NON localisée : `c/` est exclu du matcher de `src/proxy.ts` (sinon la règle « 0bis » la
// renverrait en 301 vers `/fr/c/...`, puis 404). Le proxy ne passant plus, la route pose ses propres en-têtes.
// Pas de `Response.redirect` : ses en-têtes sont immuables.

import { resoudreScanCarte } from "@/features/apporteurs-reseau/carte-resolution";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function repondre(
  req: Request,
  ctx: { params: Promise<{ code?: string[] }> },
): Promise<Response> {
  const { code } = await ctx.params;
  const cible = await resoudreScanCarte(code ?? [], req.headers);
  return new Response(null, {
    status: 302,
    headers: {
      Location: cible,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export { repondre as GET, repondre as HEAD };
