import Image from "next/image";
import { UnsplashCredit } from "@/components/media/UnsplashCredit";
import type { GabaritPage } from "@/lib/blog/photos-repli";
import {
  estUrlPhotoUnsplash,
  photoAffichable,
  urlUnsplashLargeur,
} from "@/lib/images/photo-unsplash";
import {
  altIllustrationParCategorie,
  urlIllustrationArticle,
} from "@/lib/seo/illustration-article";

interface PhotoArticleProps {
  readonly gabarit?: GabaritPage;
  readonly src: string | null;
  readonly alt: string | null;
  readonly titre: string;
  readonly photographerName?: string | null | undefined;
  readonly photographerUrl?: string | null | undefined;
  /** F148 (D5) : dimensions d'origine de la photo, si elles ont été MESURÉES (jamais devinées). */
  readonly largeur?: number | null | undefined;
  readonly hauteur?: number | null | undefined;
  /** Libellé facultatif tiré des métadonnées (décor `aria-hidden`) ; sinon absent. */
  readonly etiquette?: string | null;
}

/**
 * `figure.visuel > div.visuel__cadre` : ratio 16/10 réservé (CLS = 0), `loading="eager"` +
 * `fetchPriority="high"` (élément LCP probable). Un ancien article garde sa photo (et son crédit
 * Unsplash) ; sans photo, c'est l'illustration de rubrique (PNG 1200 × 675 servi tel quel,
 * `unoptimized`), jamais une photo de repli.
 */
export function PhotoArticle({
  src,
  alt,
  titre,
  photographerName,
  photographerUrl,
  largeur,
  hauteur,
  etiquette,
}: PhotoArticleProps) {
  // Une photo Unsplash sans crédit complet n'est pas montrée : illustration de rubrique.
  const photoRetenue =
    src &&
    (!estUrlPhotoUnsplash(src) ||
      photoAffichable(src, { nom: photographerName, url: photographerUrl }))
      ? src
      : null;
  const source = photoRetenue ?? urlIllustrationArticle(null);
  const estIllustration = source.startsWith("/api/og/article/");
  // F122 : une photo Unsplash est servie DEPUIS Unsplash (URL de l'API, largeur adaptée au cadre
  // de 800 px à 2x), jamais resservie par /_next/image depuis notre domaine ; le LCP et le CLS
  // restent tenus (cadre 16/10 réservé, `loading="eager"` + `fetchPriority="high"`).
  const unsplash = estUrlPhotoUnsplash(source);
  // D5 : width/height déclarés quand les dimensions sont connues (rapport conservé, 1200 px de large
  // pour une photo Unsplash servie à `w=1200`) ; sinon `fill` dans le cadre 16/10, comme avant.
  const mesuree =
    !estIllustration &&
    typeof largeur === "number" &&
    typeof hauteur === "number" &&
    largeur > 0 &&
    hauteur > 0;
  const dimensions = mesuree
    ? unsplash
      ? { width: 1200, height: Math.round((1200 * hauteur) / largeur) }
      : { width: largeur, height: hauteur }
    : null;
  const texte = estIllustration ? (alt ?? altIllustrationParCategorie(null)) : (alt ?? titre);
  return (
    <figure className="visuel">
      <div className="visuel__cadre">
        <Image
          src={unsplash ? urlUnsplashLargeur(source, 1200) : source}
          alt={texte}
          {...(dimensions ? dimensions : { fill: true })}
          unoptimized={estIllustration || unsplash}
          loading="eager"
          fetchPriority="high"
          sizes="(min-width: 1024px) 800px, calc(100vw - 32px)"
          className={
            dimensions
              ? "absolute inset-0 h-full w-full object-cover object-center"
              : "object-cover object-center"
          }
        />
        {etiquette ? (
          <span className="visuel__etiquette" aria-hidden="true">
            {etiquette}
          </span>
        ) : null}
      </div>
      {!estIllustration && photographerName ? (
        <figcaption>
          <UnsplashCredit photographerName={photographerName} photographerUrl={photographerUrl} />
        </figcaption>
      ) : null}
    </figure>
  );
}
