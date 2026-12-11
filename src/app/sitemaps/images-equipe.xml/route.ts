// Plan du site des images de l'équipe : la photo de chaque collaborateur publié ET indexable, rattachée à
// l'adresse de sa page. Même filtre que le plan des pages (`membresIndexablesEquipe`). Williams (statique) y figure toujours,
// même sans base. Balises title, caption, license : absentes (dépréciées par Google,
// cf. en-tête de `images-fr.xml/route.ts`). Pas d'entrée dans `images-fr.xml` (banque d'images).
// `force-dynamic` : la base est lue à chaque appel, jamais figée sur le build stub.

import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { ficheDepuisWilliams } from "@/lib/equipe/adaptateurs";
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { membresIndexablesEquipe } from "@/lib/equipe/hub";
import { SITE_URL } from "@/lib/seo";
import { SITEMAP_CACHE_HEADER } from "@/server/image-bank/constants";
import { escapeXml } from "@/lib/xml";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  let membres: Awaited<ReturnType<typeof listPublishedMembers>> = [];
  try {
    membres = membresIndexablesEquipe(await listPublishedMembers());
  } catch {
    membres = [];
  }

  const entrees: string[] = [];
  // Williams est statique (aucune base) : son portrait, à nom de fichier propre, figure toujours au plan.
  const williams = ficheDepuisWilliams().fiche;
  if (williams.photo) {
    entrees.push(
      `  <url>\n    <loc>${escapeXml(`${SITE_URL}/fr/equipe/${williams.slug}`)}</loc>\n    <image:image>\n      <image:loc>${escapeXml(`${SITE_URL}${williams.photo.src}`)}</image:loc>\n    </image:image>\n  </url>`,
    );
  }
  for (const m of membres) {
    // Une photo non validée a déjà été retirée par `sansChampsDeValidation` : pas de photo, pas d'entrée.
    const photo = ficheDepuisMembre(m).fiche.photo;
    if (!photo?.src.startsWith("/equipe/photo/")) continue;
    entrees.push(
      `  <url>\n    <loc>${escapeXml(`${SITE_URL}/fr/equipe/${m.slug}`)}</loc>\n    <lastmod>${m.updatedAt.toISOString()}</lastmod>\n    <image:image>\n      <image:loc>${escapeXml(`${SITE_URL}${photo.src}`)}</image:loc>\n    </image:image>\n  </url>`,
    );
  }

  const corps = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entrees.join("\n")}\n</urlset>\n`;
  return new Response(corps, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": SITEMAP_CACHE_HEADER,
    },
  });
}
