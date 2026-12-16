// Anciennes images de partage (fichiers statiques) → cartes du système d'images.
//
// Les fichiers restent sur le disque (aucun n'est supprimé) ; seule l'adresse est redirigée, en 301,
// vers la carte de la charte qui lui correspond. Un seul saut, aucune adresse sans langue à étendre.
// Branché dans `next.config.ts` (`redirects()`), donc sans coût dans le proxy ni dans le bundle.
//
//   - images du blog (`/og/blog/<slug>.webp`) → illustration de rubrique `/api/og/article/generale`
//     (le blog n'a pas de titre dans le dépôt, il est en base : aucun titre n'est fabriqué depuis le
//     slug) ;
//   - pages d'offre (`/og/pages/…`) → les cartes à contenu fixe de `/api/og/images/<slug>` ;
//   - anciennes images de route Next retirées par le système d'images (sinon 404 sur des URL déjà
//     émises en og:image et gardées par les réseaux et Google Images) : celle des pages ville
//     (`opengraph-image` du segment, supprimé) → `/api/og/ville/<slug>`, et celles du Tour
//     (`opengraph-image.jpg`, `twitter-image.jpg`, déplacées dans `private/`) → sa carte fixe.
//
// Vocabulaire : jamais « réseau » ni « apporteur » dans une image (gardé par le test).

import { OG_BLOG_RAPATRIE } from "../../content/og-blog-manifest";

export interface RedirectionVisuel {
  source: string;
  destination: string;
  statusCode: 301;
}

/** Version du rendu (`IMAGES_VERSION` du module d'images), recopiée pour ne rien importer ici. */
const VERSION = "1";

const DESTINATION_BLOG = "/api/og/article/generale";

const PAGES: ReadonlyArray<readonly [string, string]> = [
  ["/og/pages/appel-45-min-gratuit.png", `/api/og/images/diagnostic-ia?v=${VERSION}`],
  ["/og/pages/guide-ia-2026-gratuit.png", `/api/og/images/guide-ia?v=${VERSION}`],
  ["/tour-france-ia/opengraph-image.jpg", `/api/og/images/tour-france-ia?v=${VERSION}`],
  ["/tour-france-ia/twitter-image.jpg", `/api/og/images/tour-france-ia?v=${VERSION}`],
  // Ancien `src/app/[locale]/implantations/[region]/[ville]/opengraph-image.tsx` (supprimé).
  ["/:locale(fr|en)/implantations/:region/:ville/opengraph-image", "/api/og/ville/:ville"],
];

export function redirectionsAnciensVisuels(): RedirectionVisuel[] {
  const blog = Object.values(OG_BLOG_RAPATRIE).map((source) => ({
    source,
    destination: DESTINATION_BLOG,
    statusCode: 301 as const,
  }));
  const pages = PAGES.map(([source, destination]) => ({
    source,
    destination,
    statusCode: 301 as const,
  }));
  return [...blog, ...pages];
}
