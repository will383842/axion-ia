// Helpers partagés pour les sitemaps images des villes françaises.
// Seul `sitemap-images-villes-t1.xml` (pop >= 100 000) est vivant : les routes t2 et
// t3-t4 sont supprimées (corr-plans-images, 2026-12). Il utilise `buildPlanImagesVillesXml`
// (`image:loc` seul). `buildVilleUrlBlock` / `buildVillesSitemapXml` émettent encore les
// balises abandonnées par Google : ne plus les appeler (gardés tant que leur test les fige).

import type { VilleData } from "@/content/villes/data/types";
import { escapeXml } from "@/lib/xml";

export const VILLES_LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";
export const SITE_BASE = "https://axion-ia.com";

// Slug image générique par tier (images existantes dans public/images/)
export const GENERIC_SLUG_T3 =
  "axion-ia-formation-acculturation-ia-tpe-pme-eti-2026-photo-banniere";
export const GENERIC_SLUG_T4 =
  "axion-ia-formation-ia-comprendre-creer-transformer-humaine-augmentee-banniere";

export const REGION_LABELS: Readonly<Record<string, string>> = {
  "ile-de-france": "Île-de-France",
  "auvergne-rhone-alpes": "Auvergne-Rhône-Alpes",
  "provence-alpes-cote-d-azur": "Provence-Alpes-Côte d'Azur",
  occitanie: "Occitanie",
  "nouvelle-aquitaine": "Nouvelle-Aquitaine",
  "hauts-de-france": "Hauts-de-France",
  "grand-est": "Grand Est",
  "pays-de-la-loire": "Pays de la Loire",
  bretagne: "Bretagne",
  normandie: "Normandie",
  "bourgogne-franche-comte": "Bourgogne-Franche-Comté",
  "centre-val-de-loire": "Centre-Val de Loire",
  corse: "Corse",
};

/** Génère un bloc <url> Google Image Sitemap pour une ville. */
export function buildVilleUrlBlock(
  v: VilleData,
  imageSlug: string,
  opts: { droitsReserves?: boolean } = {},
): string {
  const region = REGION_LABELS[v.region] ?? v.region;
  const dept = v.departementLabel ?? v.departement;
  // V-11 P1-1 audit 2026-05-22 — Auparavant `/fr/ia-${v.slug}` (route inexistante)
  // → orphan URLs dans sitemap images. Aligné sur la route ville réelle :
  // `/fr/implantations/{region}/{slug}` (cohérence text sitemap + page rendue).
  const pageUrl = `${SITE_BASE}/fr/implantations/${v.region}/${v.slug}`;
  const imgUrl = `${SITE_BASE}/images/${imageSlug}.webp`;
  const title = escapeXml(`Formation IA à ${v.nameFr} — Axion-IA`);
  const caption = escapeXml(
    `Axion-IA propose des formations IA, audits IA et accompagnement à ${v.nameFr} (${dept}), en ${region}. Start-up française avec des collaborateurs, auprès des TPE et PME.`,
  );
  const geo = escapeXml(`${v.nameFr}, ${region}, France`);

  return `  <url>
    <loc>${pageUrl}</loc>
    <image:image>
      <image:loc>${imgUrl}</image:loc>
      <image:title>${title}</image:title>
      <image:caption>${caption}</image:caption>
      <image:geo_location>${geo}</image:geo_location>
${opts.droitsReserves ? "" : `      <image:license>${VILLES_LICENSE_URL}</image:license>\n`}    </image:image>
  </url>`;
}

/** Groupe les villes par région (pour les commentaires de lisibilité dans le XML). */
export function groupByRegion(villes: ReadonlyArray<VilleData>): Map<string, VilleData[]> {
  const map = new Map<string, VilleData[]>();
  for (const v of villes) {
    if (!map.has(v.region)) map.set(v.region, []);
    map.get(v.region)!.push(v);
  }
  return map;
}

/** Construit le XML complet d'un sitemap images villes. */
export function buildVillesSitemapXml(
  villes: ReadonlyArray<VilleData>,
  getImageSlug: (v: VilleData) => string,
  comment: string,
  /** Image sous « tous droits réservés » : aucune `image:license` (jamais l'URL CC BY). */
  estReservee: (imageSlug: string) => boolean = () => false,
): string {
  const byRegion = groupByRegion(villes);
  const urlBlocks: string[] = [];

  for (const [region, regionVilles] of byRegion) {
    const label = REGION_LABELS[region] ?? region;
    urlBlocks.push(`  <!-- === ${label.toUpperCase()} === -->`);
    for (const v of regionVilles) {
      urlBlocks.push(
        buildVilleUrlBlock(v, getImageSlug(v), {
          droitsReserves: estReservee(getImageSlug(v)),
        }),
      );
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <!-- ${comment} — ${villes.length} URLs -->
  <!-- CC BY 4.0 — © 2026 Axion-IA -->
${urlBlocks.join("\n")}
</urlset>
`;
}

/** Un même visuel ne peut pas être déclaré sur plus de ce nombre d'URL de villes. */
export const MAX_VILLES_PAR_VISUEL = 3;

/**
 * Plan d'images des villes : `<image:loc>` seul (Google a abandonné title, caption,
 * geo_location et license en 2022). Une ville sans visuel propre (`getImageSlug`
 * rend `null`) ne déclare AUCUNE image, et un visuel partagé par plus de
 * `MAX_VILLES_PAR_VISUEL` villes n'est déclaré pour aucune : un visuel générique répété
 * sur des dizaines d'URL ne dit rien à Google Images.
 */
export function buildPlanImagesVillesXml(
  villes: ReadonlyArray<VilleData>,
  getImageSlug: (v: VilleData) => string | null,
  comment: string,
): string {
  const parVisuel = new Map<string, number>();
  for (const v of villes) {
    const slug = getImageSlug(v);
    if (slug) parVisuel.set(slug, (parVisuel.get(slug) ?? 0) + 1);
  }
  const blocs: string[] = [];
  let nb = 0;
  for (const v of villes) {
    const slug = getImageSlug(v);
    if (!slug || (parVisuel.get(slug) ?? 0) > MAX_VILLES_PAR_VISUEL) continue;
    nb += 1;
    blocs.push(`  <url>
    <loc>${SITE_BASE}/fr/implantations/${v.region}/${v.slug}</loc>
    <image:image>
      <image:loc>${SITE_BASE}/images/${slug}.webp</image:loc>
    </image:image>
  </url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <!-- ${comment} — ${nb} URLs -->
${blocs.join("\n")}
</urlset>
`;
}
