/**
 * Fichier pur : aucun import de `next/cache`, utilisable depuis le worker.
 */

import { adressePhoto, type FormatAdressePhoto, type LargeurAdressePhoto } from "./photo-adresse";
import type { Accord } from "./types";

const LARGEURS: readonly LargeurAdressePhoto[] = [1024, 640, 256];
const FORMATS: readonly FormatAdressePhoto[] = ["avif", "webp"];

/**
 * Adresses MÉDIAS d'une fiche à purger chez Cloudflare au retrait (audit ZA D2) : les six adresses lisibles
 * de la photo (si elle en a une) et l'image de partage `/api/og/equipe/<slug>`. Sans cela, la photo d'une
 * personne qui a retiré son accord reste servie par l'edge jusqu'à l'expiration de son `s-maxage`.
 */
export function cheminsMediasFiche(
  slug: string,
  photo: { jeton: string; accord: Accord } | null,
): string[] {
  const photos = photo
    ? LARGEURS.flatMap((l) =>
        FORMATS.map((f) => adressePhoto({ slug, accord: photo.accord, jeton: photo.jeton }, l, f)),
      )
    : [];
  return [`/api/og/equipe/${slug}`, ...photos];
}

/** Page du fondateur : porte la section « L'équipe d'Axion-IA.com », qui liste les personnes publiées. */
export const CHEMIN_PAGE_WILLIAMS = "/fr/equipe/williams";

/**
 * Page « Rejoindre » : sa carte des régions (`CarteRegions`, lue par `chargerPresenceRegions`) affiche le prénom,
 * la ville et le lien de chaque personne publiée, en ISR d'une heure. Sans elle dans la liste, un retrait d'accord
 * y laissait le prénom et un lien mort jusqu'à 1 h (plus le cache de l'edge).
 */
export const CHEMIN_PAGE_REJOINDRE = "/fr/devenir-commercial-ia";

// Liste UNIQUE des chemins publics d'une fiche. C3, LLMS-1, L-REG, D10, F3 et DUP-1a s'en servent ; aucune autre liste. Un chemin pas encore servi (plan des images avant C3) répond 404 : le purger est sans effet. extras = chemins de région/ville (L-REG) et adresses de photo (retrait).
export function cheminsPublicsFiche(slug: string, extras: ReadonlyArray<string> = []): string[] {
  const ordre = [
    `/fr/equipe/${slug}`,
    "/fr/equipe",
    // Accueil : sa carte des collaborateurs liste les personnes publiées ; un retrait d'accord doit l'atteindre.
    "/fr",
    // Image de partage (même URL qu'avant) : une photo, un prénom ou une ville changés doivent se voir dans les
    // aperçus sans attendre le `s-maxage`. Un seul chemin : le plafond de purge coupe la fin de la liste.
    `/api/og/equipe/${slug}`,
    // Page de Williams : sa section liste les personnes publiées, donc un retrait (y compris par le worker) doit
    // la mettre à jour tout de suite. Placée avant les extras : le plafond de purge coupe la fin de la liste.
    CHEMIN_PAGE_WILLIAMS,
    ...extras,
    "/sitemap/pages.xml",
    "/sitemaps/equipe.xml",
    "/sitemaps/images-equipe.xml",
    "/sitemap-index.xml",
    "/llms.txt",
    "/llms-full.txt",
    // En dernier : toujours revalidée à l'origine ; à l'edge, la liste d'un retrait (23 à 26 chemins) reste
    // sous le plafond de 30 avec elle, et elle ne passe jamais devant les photos ni les plans.
    CHEMIN_PAGE_REJOINDRE,
  ];
  // Ordre = priorité (le plafond de purge coupe la fin).
  return [...new Set(ordre)];
}
