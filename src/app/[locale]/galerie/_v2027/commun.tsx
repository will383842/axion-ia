import type { ComponentProps, CSSProperties, ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import type { GalleryGrid } from "@/components/galerie/GalleryGrid";
import { taillesVignetteFiche } from "@/lib/galerie/cadre-fiche";
import { marqueEntiere, texteFini } from "@/lib/galerie/typographie";
import { imageVersionFor, withImageVersion } from "@/server/image-bank/utils/paths";
import { titreAffiche } from "@/server/image-bank/utils/titre-affiche";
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
 * (ni sur un logo, ni sur une image réservée), légende liée. La première image peut être prioritaire (candidate LCP sous le héros).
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
        const titre = titreAffiche(t.title, img);
        const href = `/fr/galerie/${t.slug}`;
        const libre = estSousLicenceLibre({ ...img, slug: t.slug, slugCanonique: img.slug });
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
                    alt={marqueEntiere(t.alt ?? titre)}
                    fill
                    sizes="(min-width: 900px) 24vw, (min-width: 640px) 32vw, 48vw"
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
                    {/* Un seul enfant : le lien est en `inline-flex`, chaque morceau y ferait une colonne. */}
                    <span>{texteFini(titre)}</span>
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

/**
 * Cadre UNIQUE des pages d'image : même taille quel que soit le format (bannière, carré, affiche, portrait, logo).
 * La place est réservée par la feuille (`aspect-ratio`, CLS = 0) ; `--l` et `--h` (dimensions réelles) donnent à l'image
 * sa taille exacte dans le cadre : entière, jamais rognée, déformée ni agrandie au-delà de sa taille.
 */
export function CadreImage2027({
  largeur,
  hauteur,
  vignette = false,
  children,
}: {
  largeur: number;
  hauteur: number;
  vignette?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={vignette ? "gf-cadre gf-cadre--vignette" : "gf-cadre"}
      style={{ "--l": largeur, "--h": hauteur } as CSSProperties}
    >
      {children}
    </span>
  );
}

/** Images voisines d'une fiche : un seul lien par image (vignette et titre), cadre carré identique pour toutes. */
export function Voisines2027({ images }: { images: ReadonlyArray<ImageGalerie> }) {
  return (
    <ul className="gf-voisines">
      {images.map((img) => {
        const t = img.translations[0];
        if (!t) return null;
        const titre = titreAffiche(t.title, img);
        const largeur = img.width || 1200;
        const hauteur = img.height || 1200;
        return (
          <li key={img.id}>
            <Link href={`/fr/galerie/${t.slug}`} prefetch={false}>
              <CadreImage2027 largeur={largeur} hauteur={hauteur} vignette>
                <Image
                  src={srcImage(img)}
                  alt={marqueEntiere(t.alt ?? titre)}
                  width={largeur}
                  height={hauteur}
                  sizes={taillesVignetteFiche(largeur, hauteur)}
                />
              </CadreImage2027>
              <span className="gf-voisine-t">{texteFini(marqueEntiere(titre))}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
