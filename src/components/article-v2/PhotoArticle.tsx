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
  const texte = estIllustration ? (alt ?? altIllustrationParCategorie(null)) : (alt ?? titre);
  return (
    <figure className="visuel">
      <div className="visuel__cadre">
        <Image
          src={unsplash ? urlUnsplashLargeur(source, 1200) : source}
          alt={texte}
          fill
          unoptimized={estIllustration || unsplash}
          loading="eager"
          fetchPriority="high"
          sizes="(min-width: 1024px) 800px, calc(100vw - 32px)"
          className="object-cover object-center"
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
