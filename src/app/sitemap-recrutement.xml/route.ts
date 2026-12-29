// Sitemap dédié au module recrutement commercial (devenir-commercial-ia).
// Route Handler XML brut isolé — ne touche PAS au sitemap.ts principal.
// Référencé dans `sitemap-index.xml` (CUSTOM_SITEMAPS).
//
// N'émet QUE la page France, la candidature et les landings indexables : les 40 pages ville ont été
// retirées, redirigées vers la page France par `proxy.ts` (offre commune
// ≈ 89 % de contenu identique → doorway). Il n'y a plus de visibilité PAR
// VILLE : l'offre d'emploi schema.org multi-lieux qui la portait a été retirée
// le 2026-09-19 (décision Will B5). B5 est levée le 25/11/2026 pour la SEULE page
// principale (un JobPosting prudent, mono-lieu, à distance) ; /memo-isere reste exclue.
//
// FR canonique uniquement (EN désactivé 2026-05-16 → 301, hors crawl budget).

import { reponseSitemapConditionnelle } from "@/lib/seo/sitemap-conditionnel";
import {
  APPORTEUR_JOB_POSTING_DATE_POSTED,
  COMMERCIAL_OFFER_DATE_POSTED,
} from "@/content/recrutement/dates";
import { entreesPlan } from "@/features/pages-apporteurs/plan-et-llms";
import { etatEffectifPages } from "@/features/pages-apporteurs/vagues/etat-effectif";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 86400;

export async function GET(): Promise<Response> {
  // lastmod = date de référence de la page France (`dates.ts`) — une date
  // stable, et surtout pas BUILD_TIME, qui avançait à chaque deploy sans
  // changement de la page.
  // Le hub porte aussi le JobPosting : sa date la plus récente des deux.
  const lmHub =
    APPORTEUR_JOB_POSTING_DATE_POSTED > COMMERCIAL_OFFER_DATE_POSTED
      ? APPORTEUR_JOB_POSTING_DATE_POSTED
      : COMMERCIAL_OFFER_DATE_POSTED;
  const lm = COMMERCIAL_OFFER_DATE_POSTED;
  const entries: Array<{
    path: string;
    priority: string;
    freq: string;
    lastmod: string;
    image?: string;
  }> = [
    { path: "/devenir-commercial-ia", priority: "0.9", freq: "weekly", lastmod: lmHub },
    { path: "/devenir-commercial-ia/candidature", priority: "0.7", freq: "monthly", lastmod: lm },
    // Landing presse « Le Mémo de l'Isère » (2026-08-12), refondue le 2026-11-09.
    { path: "/memo-isere", priority: "0.9", freq: "weekly", lastmod: lm },
    // Page des apporteurs d'affaires : indexable depuis la décision du dirigeant du 24/12/2026.
    { path: "/apporteur-affaires", priority: "0.9", freq: "weekly", lastmod: lm },
    // `/apporteur-affaires-independant-formation-ia-entreprise` n'y figure plus : depuis le
    // 2026-11-09 elle affiche la même offre que la page principale, en `noindex, follow`.
  ];

  // Guides des apporteurs : les pages du code et celles ouvertes en base. Base illisible sans lecture précédente :
  // on lève, et la version déjà servie est conservée.
  const guides = (await entreesPlan(await etatEffectifPages())).map(({ loc, lastmod, image }) => ({
    path: loc.slice(`${SITE_URL}/fr`.length),
    priority: "0.7",
    freq: "monthly",
    lastmod,
    ...(image ? { image } : {}),
  }));

  const urls = [...entries, ...guides]
    .map((e) => {
      const loc = `${SITE_URL}/fr${e.path}`;
      const image = e.image
        ? `\n    <image:image>\n      <image:loc>${e.image}</image:loc>\n    </image:image>`
        : "";
      return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${e.lastmod}</lastmod>\n    <changefreq>${e.freq}</changefreq>\n    <priority>${e.priority}</priority>${image}\n  </url>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>`;

  // Route figée au build (`force-static`) : la requête y est illisible, le prérendu échouerait.
  return reponseSitemapConditionnelle(undefined, xml, {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
  });
}
