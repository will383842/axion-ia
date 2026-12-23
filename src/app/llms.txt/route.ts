// llms.txt — la fiche d'identité d'Axion-IA.com pour les IA et les agents (norme : llmstxt.org).
//
// Refonte du 20/11/2026 (audit `geo/llms/AUDIT-ET-PLAN-LLMS-TXT.md`). Le fichier suit la norme :
// un titre, la présentation officielle en citation, des faits clés, puis des sections de liens
// « - [titre](url): description », et une section « Optional » pour ce qu'une IA peut sauter.
// L'ordre des sections, l'absence de doublon et de mot interdit, et la validité de chaque lien
// sont verrouillés par `src/app/_llms/llms-cible.spec.ts`.
//
// 🔑 Rien n'est écrit en dur qui puisse diverger du site : présentation, prix, garantie,
// déduction, rendez-vous gratuit et réponses de référence sont IMPORTÉS. Ce fichier ne dit rien
// du déplacement ni des conditions de règlement (décisions en cours chez le dirigeant).
// `llms-full.txt` reprend le même en-tête et développe chaque section.

import { construireLlmsTxt } from "@/app/_llms/llms-txt-court";

// 🔁 `nodejs` et non `edge` (lot W3 des vidéos, ADR 0070) : la section « Vidéos » lit la
// base (via `lecture.ts`, qui rend [] interrupteur éteint ou base factice du build). Jamais
// `force-static` : le build stub y figerait « aucune vidéo ». Rendu à la demande ; le cache
// est celui du CDN (`Cache-Control`), pas un ISR Next.
export const runtime = "nodejs";
// 🔑 Rendu À LA DEMANDE (02/12/2026 : même défaut que `sitemap-blog.xml`). En ISR, la route est
// prérendue au build avec `DATABASE_URL=stub.invalid` : la section Blog y est vide et le fichier
// part dans l'image sans articles. Le cache est porté par `Cache-Control` (CDN), pas par Next.
// Panne de la base : lecture stricte des articles ; en cas d'échec la réponse part en `no-store`.
export const dynamic = "force-dynamic";

export async function GET() {
  const { texte, blogIndisponible } = await construireLlmsTxt();

  return new Response(texte, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      // Base muette : liste d'articles incomplète → jamais mise en cache (ni CDN ni navigateur).
      "Cache-Control": blogIndisponible
        ? "no-store"
        : "public, max-age=3600, stale-while-revalidate=86400, stale-if-error=604800",
      // Lisible par tous, mais sans intérêt dans les résultats de recherche.
      "X-Robots-Tag": "noindex",
    },
  });
}
