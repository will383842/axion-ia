/**
 * Fichier pur : aucun import de `next/cache`, utilisable depuis le worker.
 */

// Liste UNIQUE des chemins publics d'une fiche. C3, LLMS-1, L-REG, D10, F3 et DUP-1a s'en servent ; aucune autre liste. Un chemin pas encore servi (plan des images avant C3) répond 404 : le purger est sans effet. extras = chemins de région/ville (L-REG) et adresses de photo (retrait).
export function cheminsPublicsFiche(slug: string, extras: ReadonlyArray<string> = []): string[] {
  const ordre = [
    `/fr/equipe/${slug}`,
    "/fr/equipe",
    ...extras,
    "/sitemap/pages.xml",
    "/sitemaps/images-equipe.xml",
    "/sitemap-index.xml",
    "/llms.txt",
    "/llms-full.txt",
  ];
  // Ordre = priorité (le plafond de purge coupe la fin).
  return [...new Set(ordre)];
}
