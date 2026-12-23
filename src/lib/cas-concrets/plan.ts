/**
 * Plan du site des cas concrets : le hub et les cas PUBLIÉS, rien d'autre. SERVEUR SEULEMENT.
 * Servi par `app/sitemap-cas-concrets.xml/route.ts`.
 */
import "server-only";

import { enrichiParId } from "@/lib/cas-concrets/chargeur-enrichis";
import { casConcretsAllumes } from "@/lib/cas-concrets/cle";
import {
  casPublies,
  datesDuCas,
  dateDernierePublication,
  type EtatPublication,
} from "@/lib/cas-concrets/publication";
import { URL_HUB, imagePartage, urlCas } from "@/lib/cas-concrets/seo";

export interface EntreePlan {
  loc: string;
  lastmod: string;
  image?: string | undefined;
}

/**
 * Les entrées du plan. Tableau vide si la clé est éteinte ou si aucun cas n'est publié.
 * `etat` : l'état effectif pour ce qui est servi ; absent, le plancher du code.
 */
export function planCasConcrets(etat?: EtatPublication): EntreePlan[] {
  if (etat ? !etat.allume : !casConcretsAllumes()) return [];
  const publies = casPublies(etat);
  if (publies.length === 0) return [];
  return [
    { loc: URL_HUB, lastmod: dateDernierePublication(etat) },
    ...publies.map((c) => ({
      loc: urlCas(c.slug),
      lastmod: datesDuCas(c.id, etat).modification,
      image: imagePartage(c, enrichiParId(c.id)).url,
    })),
  ];
}

const echapper = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function xmlPlan(entrees: ReadonlyArray<EntreePlan>): string {
  const urls = entrees
    .map(
      (e) =>
        `  <url>\n    <loc>${echapper(e.loc)}</loc>\n    <lastmod>${e.lastmod}</lastmod>${
          e.image
            ? `\n    <image:image>\n      <image:loc>${echapper(e.image)}</image:loc>\n    </image:image>`
            : ""
        }\n  </url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`;
}
