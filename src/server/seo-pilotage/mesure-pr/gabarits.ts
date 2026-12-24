/**
 * Liste FERMÉE des chemins de code qui changent le SEO (P-mesure-8). Module PUR.
 *
 * - Gabarit de pages : `src/app/[locale]/<dossier>/**` → pages publiques `/fr/<dossier>`.
 * - Gabarit « site » : ce qui touche toutes les pages (métadonnées, JSON-LD, robots, plans du site,
 *   mise en page racine). Sans pages hors gabarit, il n'a pas de témoin : verdict indéterminé.
 */
export const GABARIT_SITE = "site";

const DOSSIERS = [
  "a-propos",
  "actualites",
  "audit",
  "avis",
  "blog",
  "carrieres",
  "cas-concrets",
  "catalogue",
  "centre-aide",
  "comparaisons",
  "connaissances",
  "contact",
  "equipe",
  "faq",
  "formations",
  "galerie",
  "glossaire",
  "guides",
  "implantations",
  "implementation",
  "interventions",
  "livres",
  "roi",
  "secteurs",
  "tarifs",
  "un-a-un",
  "videos",
] as const;

const DE_TOUT_LE_SITE: ReadonlyArray<RegExp> = [
  /^src\/lib\/seo(\.ts$|-|\/)/,
  /^src\/app\/(robots|sitemap)\.ts$/,
  /^src\/app\/sitemaps?[^/]*\//,
  /^src\/app\/\[locale\]\/layout\.tsx$/,
];

const DE_TEST = /(\.(spec|test)\.[tj]sx?$)|(\/__tests__\/)/;

/** Gabarits touchés par une liste de fichiers : sans doublon, triés. */
export function gabaritsDeFichiers(fichiers: ReadonlyArray<string>): string[] {
  const vus = new Set<string>();
  for (const f of fichiers) {
    if (DE_TEST.test(f)) continue;
    if (DE_TOUT_LE_SITE.some((r) => r.test(f))) {
      vus.add(GABARIT_SITE);
      continue;
    }
    const dossier = /^src\/app\/\[locale\]\/([^/]+)\//.exec(f)?.[1];
    if (dossier && (DOSSIERS as ReadonlyArray<string>).includes(dossier)) vus.add(dossier);
  }
  return [...vus].sort();
}

export function estDansGabarit(chemin: string, gabarit: string): boolean {
  if (gabarit === GABARIT_SITE) return true;
  return chemin === `/fr/${gabarit}` || chemin.startsWith(`/fr/${gabarit}/`);
}
