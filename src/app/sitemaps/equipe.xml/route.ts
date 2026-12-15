// Plan du site des fiches de l'équipe : une adresse par fiche publiée et indexable (même filtre que le
// plan des pages et celui des images : `membresIndexablesEquipe`), avec le vrai `lastmod` (dernière
// modification de la fiche). Williams (statique) y figure toujours, même sans base ; sans date réelle, pas de `lastmod`.
// `force-dynamic` : la base est lue à chaque appel, jamais figée sur le build stub.

import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { ficheDepuisWilliams } from "@/lib/equipe/adaptateurs";
import { membresIndexablesEquipe } from "@/lib/equipe/hub";
import { SITE_URL } from "@/lib/seo";
import { escapeXml } from "@/lib/xml";

// Même cache que les autres plans du site (1 h + 24 h de revalidation), posé ici pour que ce plan
// de pages ne dépende pas du module image-bank (garde `image-bank:isolation-check`).
const SITEMAP_CACHE_HEADER = "public, max-age=3600, stale-while-revalidate=86400";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  let membres: Awaited<ReturnType<typeof listPublishedMembers>> = [];
  try {
    membres = membresIndexablesEquipe(await listPublishedMembers());
  } catch {
    membres = [];
  }

  const williams = ficheDepuisWilliams().fiche.slug;
  const vus = new Set<string>([williams]);
  const entrees: string[] = [
    `  <url>\n    <loc>${escapeXml(`${SITE_URL}/fr/equipe/${williams}`)}</loc>\n  </url>`,
  ];
  for (const m of membres) {
    // Une adresse = une ligne.
    if (vus.has(m.slug)) continue;
    vus.add(m.slug);
    const date =
      m.updatedAt instanceof Date && !Number.isNaN(m.updatedAt.getTime()) ? m.updatedAt : null;
    entrees.push(
      `  <url>\n    <loc>${escapeXml(`${SITE_URL}/fr/equipe/${m.slug}`)}</loc>${date ? `\n    <lastmod>${date.toISOString()}</lastmod>` : ""}\n  </url>`,
    );
  }

  const corps = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entrees.join("\n")}\n</urlset>\n`;
  return new Response(corps, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": SITEMAP_CACHE_HEADER,
    },
  });
}
