// Plan du site des images de l'équipe : la photo de chaque collaborateur publié, rattachée à
// l'adresse de sa page. Même filtre que le plan des pages (`membresIndexablesEquipe`). Williams (statique) y figure toujours,
// même sans base. Balises image:title et image:caption : posées (décision de Will, 13/12/2026 ; Bing et les IA les lisent, Google les ignore sans dommage).
// `image:license` : absente (la licence est dans le JSON-LD et le XMP). Pas d'entrée dans `images-fr.xml` (banque d'images).
// `force-dynamic` : la base est lue à chaque appel, jamais figée sur le build stub.

import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { ficheDepuisWilliams } from "@/lib/equipe/adaptateurs";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { membresIndexablesEquipe } from "@/lib/equipe/hub";
import { FONDATEUR_V8_REVISION_DATE } from "@/content/equipe/fondateur-v8";
import { WILLIAMS_REVISION_DATE } from "@/content/equipe/williams";
import { fichePublique } from "@/lib/equipe/regles";
import { altPortrait } from "@/lib/equipe/reponse-courte";
import { SITE_URL } from "@/lib/seo";
import {
  SitemapDbIndisponibleError,
  estPanneBase,
  reponseSitemap503,
} from "@/lib/seo/sitemap-erreur";
import { SITEMAP_CACHE_HEADER } from "@/server/image-bank/constants";
import { escapeXml } from "@/lib/xml";
import { REFONTE, type ChoixRefonte } from "@/lib/refonte/pages";
import { PORTRAITS_STABLES } from "@/content/photos-fondateur-pages";
import { PHOTOS_PRESSE_FONDATEUR } from "@/content/presse-photos-fondateur";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  let membres: Awaited<ReturnType<typeof listPublishedMembers>> = [];
  try {
    membres = membresIndexablesEquipe(await listPublishedMembers());
  } catch (err) {
    // Panne ≠ « aucune fiche » : 503 + Retry-After + no-store (Williams seul en 200 serait un plan réduit mis en cache).
    if (!estPanneBase(err)) throw err;
    console.error(
      `[sitemap-images-equipe] ${new SitemapDbIndisponibleError("images-equipe").message} — réponse 503`,
    );
    return reponseSitemap503();
  }

  // État du logo lu une fois : la même adresse que le héros et le JSON-LD de chaque page.
  const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
  const entrees: string[] = [];
  // Williams est statique (aucune base) : son portrait, à nom de fichier propre, figure toujours au plan.
  const williams = ficheDepuisWilliams().fiche;
  // `lastmod` du fondateur : la même date que `equipe.xml` (dernière révision réelle de ses textes).
  const lastmodFondateur = new Date(
    Math.max(Date.parse(WILLIAMS_REVISION_DATE), Date.parse(FONDATEUR_V8_REVISION_DATE)),
  ).toISOString();
  if (williams.photo) {
    entrees.push(
      `  <url>\n    <loc>${escapeXml(`${SITE_URL}/fr/equipe/${williams.slug}`)}</loc>\n    <lastmod>${escapeXml(lastmodFondateur)}</lastmod>\n    <image:image>\n      <image:loc>${escapeXml(`${SITE_URL}${williams.photo.src}`)}</image:loc>\n      <image:caption>${escapeXml(williams.photo.alt)}</image:caption>\n      <image:title>${escapeXml(williams.photo.alt)}</image:title>\n    </image:image>\n${PORTRAITS_STABLES.map(
        (p) =>
          `    <image:image>\n      <image:loc>${escapeXml(`${SITE_URL}${p.src}`)}</image:loc>\n      <image:caption>${escapeXml(p.alt)}</image:caption>\n      <image:title>${escapeXml(p.alt)}</image:title>\n    </image:image>`,
      ).join("\n")}\n  </url>`,
    );
  }
  // Photos de presse du fondateur (copies sous /images/presse/, non cachées de Google), rattachées à la
  // page qui les montre ET qui répond : le kit média n'existe que si la refonte « presse » est allumée.
  const pagePresse =
    (REFONTE.pages.presse as ChoixRefonte) === "nouvelle" ? "/fr/presse/kit-media" : "/fr/presse";
  entrees.push(
    `  <url>\n    <loc>${escapeXml(`${SITE_URL}${pagePresse}`)}</loc>\n    <lastmod>${escapeXml(lastmodFondateur)}</lastmod>\n${PHOTOS_PRESSE_FONDATEUR.map(
      (ph) =>
        `    <image:image>\n      <image:loc>${escapeXml(`${SITE_URL}${ph.src}`)}</image:loc>\n      <image:caption>${escapeXml(ph.alt)}</image:caption>\n      <image:title>${escapeXml(ph.alt)}</image:title>\n    </image:image>`,
    ).join("\n")}\n  </url>`,
  );
  // Portrait professionnel (veste beige) : affiché en <img> sur /fr/appel, annoncé avec cette page.
  const altAppel =
    "Williams Jullin, fondateur d'Axion-IA.com, en veste beige et chemise blanche, devant un feuillage vert";
  entrees.push(
    `  <url>\n    <loc>${escapeXml(`${SITE_URL}/fr/appel`)}</loc>\n    <lastmod>${escapeXml(lastmodFondateur)}</lastmod>\n    <image:image>\n      <image:loc>${escapeXml(`${SITE_URL}/images/axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg`)}</image:loc>\n      <image:caption>${escapeXml(altAppel)}</image:caption>\n      <image:title>${escapeXml(altAppel)}</image:title>\n    </image:image>\n  </url>`,
  );
  for (const m of membres) {
    // Une photo non validée a déjà été retirée par `sansChampsDeValidation` : pas de photo, pas d'entrée.
    const fiche = ficheDepuisMembre(m, { logoPhoto }).fiche;
    const photo = fiche.photo;
    if (!photo?.src.startsWith("/equipe/photo/")) continue;
    // La MÊME chaîne que le `alt` de la page et du hub (`altPortrait`, posée par `ficheDepuisMembre`).
    const publique = fichePublique(fiche);
    const libelle = publique ? altPortrait(publique) : photo.alt;
    entrees.push(
      `  <url>\n    <loc>${escapeXml(`${SITE_URL}/fr/equipe/${m.slug}`)}</loc>\n    <lastmod>${m.updatedAt.toISOString()}</lastmod>\n    <image:image>\n      <image:loc>${escapeXml(`${SITE_URL}${photo.src}`)}</image:loc>\n      <image:caption>${escapeXml(libelle)}</image:caption>\n      <image:title>${escapeXml(libelle)}</image:title>\n    </image:image>\n  </url>`,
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
