// Anciennes images de partage (fichiers statiques) → cartes dynamiques `/api/og`.
//
// Les fichiers restent sur le disque (aucun n'est supprimé) ; seule l'adresse est redirigée,
// en 301, vers la carte de la charte. Un seul saut, aucune adresse sans langue à étendre.
// Branché dans `next.config.ts` (`redirects()`), donc sans coût dans le proxy ni dans le bundle.
//
// ⚠️ Le blog n'a pas de titre dans le dépôt (il est en base) : le titre de la carte est dérivé du
// slug (mots séparés, sigles remis en capitales). C'est un repli lisible, pas le titre éditorial.
//
// Vocabulaire : jamais « réseau » ni « apporteur » dans une image (gardé par le test).

import { OG_BLOG_RAPATRIE } from "../../content/og-blog-manifest";

export interface RedirectionVisuel {
  source: string;
  destination: string;
  statusCode: 301;
}

const SIGLES: Readonly<Record<string, string>> = {
  ia: "IA",
  roi: "ROI",
  pme: "PME",
  eti: "ETI",
  tpe: "TPE",
  rgpd: "RGPD",
  dpia: "DPIA",
  mdr: "MDR",
  faq: "FAQ",
  dm: "DM",
  ai: "AI",
  seo: "SEO",
};

/** Titre lisible dérivé d'un slug : « audit-ia-grigny » → « Audit IA grigny ». */
export function titreDepuisSlug(slug: string): string {
  const mots = slug
    .split("-")
    .filter(Boolean)
    .map((m) => SIGLES[m] ?? m);
  const phrase = mots.join(" ");
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

function carte(titre: string): string {
  return `/api/og?${new URLSearchParams({ title: titre }).toString()}`;
}

const PAGES: ReadonlyArray<readonly [string, string]> = [
  ["/og/pages/appel-45-min-gratuit.png", "Un appel de 45 minutes, offert"],
  ["/og/pages/guide-ia-2026-gratuit.png", "Le guide IA 2026, gratuit"],
  // Fichiers de convention Next (`src/app/tour-france-ia/*-image.jpg`) : même carte pour les deux.
  [
    "/tour-france-ia/opengraph-image.jpg",
    "Vous entendez parler d'IA partout et ne savez plus par où commencer ? Nous, si.",
  ],
  [
    "/tour-france-ia/twitter-image.jpg",
    "Vous entendez parler d'IA partout et ne savez plus par où commencer ? Nous, si.",
  ],
];

export function redirectionsAnciensVisuels(): RedirectionVisuel[] {
  const blog = Object.keys(OG_BLOG_RAPATRIE).map((slug) => ({
    source: `/og/blog/${slug}.webp`,
    destination: carte(titreDepuisSlug(slug)),
    statusCode: 301 as const,
  }));
  const pages = PAGES.map(([source, titre]) => ({
    source,
    destination: carte(titre),
    statusCode: 301 as const,
  }));
  return [...blog, ...pages];
}
