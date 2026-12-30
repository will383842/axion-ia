/**
 * Image PROPRE d'une carte sans photo à la une affichable. Une seule règle pour le hub, les pages N,
 * les rubriques, les facettes et les articles liés (affichage seul, rien n'est écrit en base) :
 *   1. l'image de tête de l'article (`photoDeCarte` : Unsplash créditée, ou fichier local) ;
 *   2. sinon la première photo de son texte, créditée (nom et lien du photographe dans la légende) ;
 *   3. sinon le dessin. Deux cartes d'une même page ne montrent jamais la même photo.
 *
 * Seuls les textes des cartes AFFICHÉES et encore sans image sont lus, et seules les adresses des
 * photos (quelques centaines d'octets par article) entrent dans le cache de données de Next.
 */
import { unstable_cache } from "next/cache";
import { altImageArticle } from "@/lib/image-alt-fr";
import { photoAffichable } from "@/lib/images/photo-unsplash";
import { prisma } from "@/lib/prisma";
import { photoKeyFromUrl } from "@/server/content-gen/images/photo-quality";
import type { CarteArticle2027 } from "./commun";

/** Assez pour trouver une remplaçante quand la première est déjà prise sur la page. */
export const MAX_PHOTOS_PAR_ARTICLE = 4;

export interface PhotoDuTexte {
  readonly src: string;
  readonly alt: string;
  /** Nom du photographe. */
  readonly nom: string;
}

const ENTITES: Readonly<Record<string, string>> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
};
const decoder = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (tout, e: string) => {
    if (e[0] !== "#") return ENTITES[e.toLowerCase()] ?? tout;
    const code = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : tout;
  });

const attribut = (balise: string, nom: string) => {
  const m = new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(balise);
  return decoder(m?.[1] ?? m?.[2] ?? "");
};

/** La page d'un photographe (`/@nom`), et non le lien « Unsplash » de la légende. */
const estPageDePhotographe = (url: string) => /^https:\/\/(?:www\.)?unsplash\.com\/@/i.test(url);

/** Les photos créditées du corps d'un article, dans l'ordre. Fonction pure. */
export function photosDuTexte(html: string): PhotoDuTexte[] {
  const photos: PhotoDuTexte[] = [];
  for (const [figure] of html.matchAll(/<figure\b[^>]*>[\s\S]*?<\/figure>/gi)) {
    const img = /<img\b[^>]*>/i.exec(figure)?.[0];
    const legende = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i.exec(figure)?.[1];
    if (!img || !legende) continue;
    const src = attribut(img, "src");
    for (const lien of legende.matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a>/gi)) {
      const url = attribut(lien[1]!, "href");
      const nom = decoder(lien[2]!.replace(/<[^>]+>/g, "")).trim();
      if (!estPageDePhotographe(url) || !photoAffichable(src, { nom, url })) continue;
      photos.push({ src, alt: attribut(img, "alt"), nom });
      break;
    }
    if (photos.length === MAX_PHOTOS_PAR_ARTICLE) break;
  }
  return photos;
}

async function lirePhotos(slugs: string[]): Promise<Record<string, PhotoDuTexte[]>> {
  const lignes = await prisma.articleTranslation.findMany({
    where: { locale: "fr", slug: { in: slugs }, article: { status: "published" } },
    select: { slug: true, body: true },
  });
  return Object.fromEntries(lignes.map((l) => [l.slug, photosDuTexte(l.body ?? "")]));
}

async function photosDesArticles(slugs: string[]): Promise<Record<string, PhotoDuTexte[]>> {
  // Au build (base factice), ne rien mettre en cache : la réponse vide serait servie ensuite.
  if (slugs.length === 0 || process.env.DATABASE_URL?.includes("stub.invalid")) return {};
  const tries = [...slugs].sort();
  try {
    return await unstable_cache(() => lirePhotos(tries), ["blog-photos-du-texte", ...tries], {
      revalidate: 3600,
    })();
  } catch {
    // Hors contexte de cache (test, script) ou base indisponible : lecture directe, sinon dessin.
    try {
      return await lirePhotos(tries);
    } catch {
      return {};
    }
  }
}

const cle = (src: string) => photoKeyFromUrl(src) ?? src;

/** Les cartes d'UNE page, dans l'ordre d'affichage, chacune avec son image ou sans (dessin). */
export async function illustrerCartes(
  cartes: ReadonlyArray<CarteArticle2027>,
): Promise<CarteArticle2027[]> {
  // Les images de tête d'abord : une photo du texte ne prend jamais celle d'une autre carte.
  const prises = new Set<string>();
  const enTete = cartes.map((c) => {
    if (!c.photo || prises.has(cle(c.photo.src))) return false;
    prises.add(cle(c.photo.src));
    return true;
  });
  const photos = await photosDesArticles(cartes.filter((_, i) => !enTete[i]).map((c) => c.slug));
  return cartes.map((carte, i) => {
    if (enTete[i]) return carte;
    const { photo: _doublon, ...sansPhoto } = carte;
    const libre = photos[carte.slug]?.find((p) => !prises.has(cle(p.src)));
    if (!libre) return sansPhoto;
    prises.add(cle(libre.src));
    const alt = altImageArticle(libre.alt, carte.titre, "fr");
    return { ...sansPhoto, photo: { src: libre.src, alt, credit: libre.nom } };
  });
}
