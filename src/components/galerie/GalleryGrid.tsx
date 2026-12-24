/**
 * GalleryGrid.tsx — Grille publique image bank, style SOS-Expat.
 *
 * Gère deux familles de filePath :
 *   - Slug-based  : "images/axion-ia-*.webp" → servi depuis public/images/ (seeded)
 *   - UUID-based  : "/image-bank/{uuid}/…"   → servi depuis Docker volume (admin upload)
 */

import Image from "next/image";
import Link from "next/link";
import { libellePublic } from "@/app/[locale]/galerie/filtres";
import { estSousLicenceLibre } from "@/server/image-bank/droits-reserves";
import { isValidModule } from "@/server/image-bank/taxonomy";
import { titreAffiche } from "@/server/image-bank/utils/titre-affiche";
import { imageVersionFor, withImageVersion } from "@/server/image-bank/utils/paths";
import type { ImageAsset, ImageAssetTranslation } from "../../../prisma/generated/client";

type ImageWithTranslation = ImageAsset & {
  translations: ImageAssetTranslation[];
};

type Props = {
  images: ImageWithTranslation[];
  locale: "fr" | "en";
  cdnUrl?: string;
  /**
   * Précharge (priority + fetchPriority high) la 1ʳᵉ image. `true` sur la grille
   * hub (above-fold = candidate LCP). À passer `false` quand la grille est rendue
   * sous la ligne de flottaison (ex. « Images similaires » de la page détail) pour
   * ne pas concurrencer le LCP de l'image principale — budget Web Vitals strict.
   */
  firstImagePriority?: boolean;
  /**
   * `default` = grille hub /galerie (vignettes plus compactes, jusqu'à 6 col).
   * `compact` = teaser dense (vignettes plus petites, jusqu'à 6 col) — utilisé
   * dans l'espace presse où la galerie n'est qu'un aperçu. `sizes` réduit en
   * conséquence (perf : on ne sert pas une image surdimensionnée).
   * `section` = vignettes d'une section du hub (2 colonnes au mobile, 6 au plus large).
   */
  variant?: "default" | "compact" | "section";
};

/** Résout l'URL d'affichage en fonction du type de stockage.
 *  Priorité : filePath (image principale) — Next.js Image redimensionne
 *  automatiquement via sizes. Les thumbnails basse résolution sont exclus
 *  pour éviter les rendus flous sur la grille publique.
 */
function resolveImgSrc(img: ImageWithTranslation, baseUrl: string): string {
  // D3 — l'adresse d'affichage porte l'empreinte de contenu (`?v=…`), la même
  // que le JSON-LD et le sitemap : cache long possible, invalidation par l'URL.
  const version = imageVersionFor(img);
  // Slug-based : image principale depuis public/ (Next.js optimise la taille)
  if (!img.filePath.startsWith("/image-bank")) {
    const p = img.filePath.startsWith("/") ? img.filePath : `/${img.filePath}`;
    return withImageVersion(p, version);
  }
  // UUID-based (admin upload) — `filePath` est la source de vérité (G0), plus un
  // variant deviné : l'URL servie est exactement celle déclarée.
  return withImageVersion(`${baseUrl}${img.filePath}`, version);
}

/** Badge public : libellé de dirigeant, jamais le nom technique du module. */
function badgeModule(module: string, locale: "fr" | "en"): string | null {
  return isValidModule(module) ? libellePublic(module, locale) : null;
}

export function GalleryGrid({
  images,
  locale,
  cdnUrl,
  firstImagePriority = true,
  variant = "default",
}: Props) {
  const baseUrl = cdnUrl ?? process.env.IMAGE_BANK_CDN_URL ?? "";
  const segment = locale === "fr" ? "galerie" : "gallery";
  const isCompact = variant === "compact";
  const isSection = variant === "section";
  const gridClassName = isCompact
    ? "grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
    : isSection
      ? "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
      : "grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";
  // `sizes` aligné sur la largeur réelle d'une colonne pour ne pas servir une
  // image trop lourde (budget Web Vitals). Compact = colonnes plus étroites.
  const imgSizes = isSection
    ? "(min-width: 1024px) 16vw, (min-width: 640px) 33vw, 50vw"
    : "(min-width: 1280px) 16vw, (min-width: 1024px) 20vw, (min-width: 640px) 25vw, 33vw";

  if (images.length === 0) {
    return (
      <p className="text-fg-soft py-12 text-center">
        {locale === "fr"
          ? "Aucune image pour les filtres sélectionnés."
          : "No images for the selected filters."}
      </p>
    );
  }

  return (
    <ul
      className={gridClassName}
      aria-label={locale === "fr" ? "Galerie d'images" : "Image gallery"}
    >
      {images.map((img, idx) => {
        const t = img.translations[0];
        if (!t) return null;

        const detailUrl = `/${locale}/${segment}/${t.slug}`;
        const imgSrc = resolveImgSrc(img, baseUrl);
        // H7b — les vignettes d'une section du hub n'embarquent pas leur aperçu flou : il est
        // écrit en base64 dans le HTML ET répété dans la charge RSC (≈ 1 Ko × ~190 vignettes ×
        // 2-3). Le cadre est carré à taille fixe (`aspect-square`) : aucun décalage de mise en page.
        const lqipDataUrl = isSection ? undefined : (img.lqipDataUri ?? undefined);

        return (
          <li key={img.id}>
            <Link
              href={detailUrl}
              className="group focus-visible:ring-terracotta block rounded focus:outline-none focus-visible:ring-2"
              aria-label={t.alt ?? t.title ?? "Image"}
            >
              <article className="border-sand-deep overflow-hidden rounded-xl border bg-white shadow-sm transition-shadow hover:shadow-md">
                {/* Image + badge CC BY — cadre carré fixe ; le visuel s'y loge ENTIER
                    (object-contain) : aucune tête ni aucun titre coupé. */}
                <figure className="bg-sand-deep relative aspect-square overflow-hidden">
                  <Image
                    src={imgSrc}
                    alt={t.alt ?? t.title ?? "Visuel Axion-IA.com"}
                    fill
                    quality={85}
                    sizes={imgSizes}
                    placeholder={lqipDataUrl ? "blur" : "empty"}
                    {...(lqipDataUrl ? { blurDataURL: lqipDataUrl } : {})}
                    priority={idx === 0 && firstImagePriority}
                    {...(idx === 0 && firstImagePriority ? { fetchPriority: "high" as const } : {})}
                    className="object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  {/* Badge CC BY 4.0 : teaser presse seulement. Le hub dit la licence en
                      tête de page ; un badge de moins de 16 px n'y est pas toléré. */}
                  {isCompact &&
                    estSousLicenceLibre({ ...img, slug: t.slug, slugCanonique: img.slug }) && (
                      <span className="bg-mocha text-mocha-fg absolute right-2 bottom-2 rounded px-2 py-0.5 text-base font-semibold md:text-sm">
                        CC BY 4.0
                      </span>
                    )}
                </figure>

                {/* Texte */}
                <div className="p-2.5">
                  <p
                    className={`text-fg line-clamp-2 leading-snug font-semibold ${isCompact ? "text-xs" : "text-base"}`}
                  >
                    {titreAffiche(t.title, img)}
                  </p>
                  {!isSection && img.module && badgeModule(img.module, locale) && (
                    <span
                      className={`bg-bg border-sand-deep text-fg-soft mt-1 inline-block rounded-full border px-2 py-0.5 ${isCompact ? "text-[10px]" : "text-base"}`}
                    >
                      {badgeModule(img.module, locale)}
                    </span>
                  )}
                </div>
              </article>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
