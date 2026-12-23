// Plan du site dédié aux cas concrets (refonte 2027) : le hub, les cas PUBLIÉS et les situations ouvertes.
// Un cas hors vague publiée n'y figure jamais. Clé « cas-concrets » éteinte, ou aucun cas publié : 404
// (jamais un plan vide). Français seulement. Les vues filtrées (noindex) n'y sont pas.
//
// Ce plan est déclaré dans `sitemap-index.xml` (`CUSTOM_SITEMAPS`), sous la même condition : au moins une entrée.
// Les pages de cas publiées entrent donc au plan du site par ce fichier, sans passer par `app/sitemap.ts` ni par
// `src/lib/seo/fraicheur.ts` : leur date vient de leur vague (ou du contenu enrichi), pas des familles éditoriales.

import { planCasConcrets, xmlPlan } from "@/lib/cas-concrets/plan";
import { planSituations } from "@/lib/cas-concrets/situations-publication";
import { reponseSitemapConditionnelle } from "@/lib/seo/sitemap-conditionnel";

export const runtime = "nodejs";
export const dynamic = "force-static";

export function GET(): Response {
  const entrees = [...planCasConcrets(), ...planSituations()];
  if (entrees.length === 0) return new Response("Not found", { status: 404 });
  // Route figée au build (`force-static`) : la requête y est illisible, le prérendu échouerait.
  return reponseSitemapConditionnelle(undefined, xmlPlan(entrees), {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=3600, s-maxage=86400",
  });
}
