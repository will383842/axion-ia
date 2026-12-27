// Plan du site des fiches de l'équipe : une adresse par fiche publiée et indexable (seul plan qui les
// liste ; même filtre que celui des images : `membresIndexablesEquipe`), avec le vrai `lastmod` (dernière
// modification de la fiche). Williams (statique) y figure toujours, même sans base, avec la date de révision de ses textes ; une fiche sans date réelle n'a pas de `lastmod`.
// `force-dynamic` : la base est lue à chaque appel, jamais figée sur le build stub.

import { reponseSitemapConditionnelle } from "@/lib/seo/sitemap-conditionnel";
import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { ficheDepuisWilliams } from "@/lib/equipe/adaptateurs";
import { membresIndexablesEquipe } from "@/lib/equipe/hub";
import { generiquesIndexables, listFichesProvisoires } from "@/lib/equipe/provisoire-lecture";
import { lastmodFicheFondateur } from "@/lib/equipe/date-fondateur";
import { dateMajPageGenerique } from "@/lib/equipe/revision-generique";
import { SITE_URL } from "@/lib/seo";
import {
  SitemapDbIndisponibleError,
  estPanneBase,
  reponseSitemap503,
} from "@/lib/seo/sitemap-erreur";
import { escapeXml } from "@/lib/xml";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req?: Request): Promise<Response> {
  let membres: Awaited<ReturnType<typeof listPublishedMembers>> = [];
  let provisoires: Awaited<ReturnType<typeof listFichesProvisoires>> = [];
  try {
    membres = membresIndexablesEquipe(await listPublishedMembers());
  } catch (err) {
    // Panne ≠ « aucune fiche » : 503 + Retry-After + no-store (Williams seul en 200 serait un plan réduit mis en cache).
    if (!estPanneBase(err)) throw err;
    console.error(
      `[sitemap-equipe] ${new SitemapDbIndisponibleError("equipe").message} — réponse 503`,
    );
    return reponseSitemap503();
  }

  // Pages génériques (interrupteurs `equipe.page_provisoire` ou `equipe.pages_generiques_retirees` allumé : aucune), à la suite des pages complètes.
  // Lecture isolée : une erreur ici ne retire pas le reste du plan du site.
  try {
    // Coupe-circuit « Retirer les pages génériques de Google » allumé : visibles sur le site, hors du plan.
    provisoires = (await generiquesIndexables()) ? await listFichesProvisoires() : [];
  } catch {
    provisoires = [];
  }

  const williams = ficheDepuisWilliams().fiche.slug;
  // Une date dans le futur (ou illisible) n'est jamais publiée : pas de `lastmod`, comme l'index des plans.
  const maintenant = new Date();
  const lastmod = (d: Date | null): string =>
    d instanceof Date && d <= maintenant ? `\n    <lastmod>${d.toISOString()}</lastmod>` : "";
  const vus = new Set<string>([williams]);
  const entrees: string[] = [
    `  <url>\n    <loc>${escapeXml(`${SITE_URL}/fr/equipe/${williams}`)}</loc>${lastmod(await lastmodFicheFondateur())}\n  </url>`,
  ];
  for (const m of membres) {
    // Une adresse = une ligne.
    if (vus.has(m.slug)) continue;
    vus.add(m.slug);
    entrees.push(
      `  <url>\n    <loc>${escapeXml(`${SITE_URL}/fr/equipe/${m.slug}`)}</loc>${lastmod(m.updatedAt)}\n  </url>`,
    );
  }

  for (const p of provisoires) {
    if (vus.has(p.slug)) continue;
    vus.add(p.slug);
    entrees.push(
      `  <url>\n    <loc>${escapeXml(`${SITE_URL}/fr/equipe/${p.slug}`)}</loc>${lastmod(dateMajPageGenerique(p.provisoireEnLigneAt))}\n  </url>`,
    );
  }

  const corps = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entrees.join("\n")}\n</urlset>\n`;
  return reponseSitemapConditionnelle(req, corps, {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
  });
}
