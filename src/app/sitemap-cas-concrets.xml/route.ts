// Plan du site dédié aux cas concrets (refonte 2027) : le hub et les cas PUBLIÉS, rien d'autre.
// Un cas hors vague publiée n'y figure jamais. Clé « cas-concrets » éteinte, ou aucun cas publié : 404
// (jamais un plan vide). Français seulement. Les vues filtrées (noindex) n'y sont pas.
//
// ⚠️ Ce plan n'est PAS encore déclaré dans `sitemap-index.xml` : c'est une ligne à ajouter à l'allumage
// (`CUSTOM_SITEMAPS`, gardée par `planCasConcrets().length > 0`), avec l'accord de la session SEO.

import { planCasConcrets, xmlPlan } from "@/lib/cas-concrets/plan";

export const runtime = "nodejs";
export const dynamic = "force-static";

export function GET(): Response {
  const entrees = planCasConcrets();
  if (entrees.length === 0) return new Response("Not found", { status: 404 });
  return new Response(xmlPlan(entrees), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
