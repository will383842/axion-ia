// Plan du site dédié aux cas concrets (refonte 2027) : le hub, les cas PUBLIÉS et les situations ouvertes.
// Un cas hors vague publiée n'y figure jamais. Clé « cas-concrets » éteinte, ou aucun cas publié : 404
// (jamais un plan vide). Français seulement. Les vues filtrées (noindex) n'y sont pas.
//
// Ce plan est déclaré dans `sitemap-index.xml` (`CUSTOM_SITEMAPS`), sous la même condition : au moins une entrée.
// Les pages de cas publiées entrent donc au plan du site par ce fichier, sans passer par `app/sitemap.ts` ni par
// `src/lib/seo/fraicheur.ts` : leur date vient de leur vague (ou du contenu enrichi), pas des familles éditoriales.

import { casConcretsAllumes } from "@/lib/cas-concrets/cle";
import { etatEffectif } from "@/lib/cas-concrets/etat-effectif";
import { planCasConcrets, xmlPlan } from "@/lib/cas-concrets/plan";
import type { EtatPublication } from "@/lib/cas-concrets/publication";
import { etatSituations, planSituations } from "@/lib/cas-concrets/situations-publication";
import { reponseSitemapConditionnelle } from "@/lib/seo/sitemap-conditionnel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req?: Request): Promise<Response> {
  if (!casConcretsAllumes()) return new Response("Not found", { status: 404 });
  let etat: EtatPublication;
  try {
    etat = await etatEffectif();
  } catch (err) {
    // Jamais 404 ni un plan réduit : le moteur repassera.
    console.error("[sitemap-cas-concrets] base illisible :", err);
    return new Response("Service indisponible", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "600" },
    });
  }
  const entrees = [...planCasConcrets(etat), ...planSituations(etatSituations(etat))];
  if (entrees.length === 0) return new Response("Not found", { status: 404 });
  return reponseSitemapConditionnelle(req, xmlPlan(entrees), {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=300, s-maxage=600",
  });
}
