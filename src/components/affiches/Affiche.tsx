import { DOSSIER_AFFICHES, type Affiche } from "@/content/affiches";

/** Une affiche : `<picture>` natif (WebP, repli JPEG), dimensions écrites, légende visible. Composant serveur. */
export function ImageAffiche({
  affiche: a,
  lienVersImage = false,
}: {
  affiche: Affiche;
  /** La page des affiches ouvre le JPEG au clic ; ailleurs l'image est seule, sans lien ajouté. */
  lienVersImage?: boolean;
}) {
  const base = `${DOSSIER_AFFICHES}/${a.fichier}`;
  const tailles = "(min-width: 1024px) 360px, (min-width: 640px) 45vw, 92vw";
  const image = (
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
  );
  return (
    <figure className="af-fig">
      {lienVersImage ? (
        <a className="af-lien-img" href={`${base}.jpg`}>
          {image}
        </a>
      ) : (
        image
      )}
      {/* Jamais « : » en tête de ligne. */}
      <figcaption>{a.legende.replace(/ ([:;?!])/g, "\u00a0$1")}</figcaption>
    </figure>
  );
}
