import { DOSSIER_AFFICHES, type Affiche } from "@/content/affiches";

/** Une affiche : `<picture>` natif (WebP, repli JPEG), dimensions écrites, légende visible. Composant serveur. */
export function ImageAffiche({ affiche: a }: { affiche: Affiche }) {
  const base = `${DOSSIER_AFFICHES}/${a.fichier}`;
  const tailles = "(min-width: 1024px) 360px, (min-width: 640px) 45vw, 92vw";
  return (
    <figure className="af-fig">
      <a className="af-lien-img" href={`${base}.jpg`}>
        <picture>
          <source
            type="image/webp"
            srcSet={`${base}-800.webp 800w, ${base}.webp ${a.largeur}w`}
            sizes={tailles}
          />
          <img
            src={`${base}.jpg`}
            srcSet={`${base}-800.jpg 800w, ${base}.jpg ${a.largeur}w`}
            sizes={tailles}
            alt={a.alt}
            width={a.largeur}
            height={a.hauteur}
            loading="lazy"
            decoding="async"
          />
        </picture>
      </a>
      <figcaption>{a.legende}</figcaption>
    </figure>
  );
}
