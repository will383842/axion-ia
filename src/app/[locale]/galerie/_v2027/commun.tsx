import type { ComponentProps } from "react";
import Image from "next/image";
import Link from "next/link";
import type { GalleryGrid } from "@/components/galerie/GalleryGrid";
import { imageVersionFor, withImageVersion } from "@/server/image-bank/utils/paths";
import { cleanImageTitle } from "@/server/image-bank/utils/title";
import { estSousLicenceLibre } from "@/server/image-bank/droits-reserves";

/** Image lue avec sa traduction : le contrat de `GalleryGrid`, repris tel quel. */
export type ImageGalerie = ComponentProps<typeof GalleryGrid>["images"][number];

/** Adresse d'affichage : même règle que `GalleryGrid` (empreinte de contenu `?v=…`, stockage slug ou volume). */
export function srcImage(img: ImageGalerie): string {
  const version = imageVersionFor(img);
  if (!img.filePath.startsWith("/image-bank")) {
    const p = img.filePath.startsWith("/") ? img.filePath : `/${img.filePath}`;
    return withImageVersion(p, version);
  }
  return withImageVersion(`${process.env["IMAGE_BANK_CDN_URL"] ?? ""}${img.filePath}`, version);
}

/** Illustration de la maquette (SVG du dépôt), décorative ou descriptive, cadre 16/9 réservé. */
export function Scene({
  src,
  alt,
  prioritaire = false,
}: {
  src: string;
  alt: string;
  prioritaire?: boolean;
}) {
  return (
    <span className="ac-cadre">
      <Image
        src={src}
        alt={alt}
        fill
        sizes="(min-width: 900px) 45vw, 100vw"
        unoptimized
        {...(prioritaire ? { loading: "eager" as const, fetchPriority: "high" as const } : {})}
      />
    </span>
  );
}

/**
 * Grille d'images de la maquette : cadre 16/9 réservé (CLS = 0), image entière (jamais coupée), badge de licence
 * (pas sur un logo), légende liée. La première image peut être prioritaire (candidate LCP sous le héros).
 */
export function GrilleImages2027({
  images,
  prioritaire = false,
  badge = true,
}: {
  images: ReadonlyArray<ImageGalerie>;
  prioritaire?: boolean;
  badge?: boolean;
}) {
  return (
    <ul className="gg-gal">
      {images.map((img, i) => {
        const t = img.translations[0];
        if (!t) return null;
        const titre = cleanImageTitle(t.title);
        const href = `/fr/galerie/${t.slug}`;
        const logo = img.module === "logo";
        // « CC BY » seulement si l'image n'est ni un logo ni sous droits réservés.
        const libre =
          !logo && estSousLicenceLibre({ ...img, slug: t.slug, slugCanonique: img.slug });
        return (
          <li key={img.id}>
            <figure>
              <Link
                className="gg-img"
                href={href}
                prefetch={false}
                aria-label={`Voir l’image : ${titre}`}
              >
                <span className="ac-cadre gg-contain">
                  <Image
                    src={srcImage(img)}
                    alt={t.alt ?? titre}
                    fill
                    sizes="(min-width: 900px) 24vw, 48vw"
                    {...(prioritaire && i === 0
                      ? { loading: "eager" as const, fetchPriority: "high" as const }
                      : {})}
                  />
                </span>
                {badge && libre ? (
                  <span className="gg-lic" aria-hidden="true">
                    CC BY
                  </span>
                ) : null}
              </Link>
              <figcaption>
                <p>
                  <Link href={href} prefetch={false}>
                    {titre}
                  </Link>
                </p>
              </figcaption>
            </figure>
          </li>
        );
      })}
    </ul>
  );
}
