/**
 * L'image d'une page (`src/content/images-de-page-2027.ts`) : petite, légendée, différée, dimensions écrites
 * (aucun saut). Composant SERVEUR. `ImageObject` avec crédit seul, jamais l'image principale de la page.
 */
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { imageDeLaPage, srcImageDePage } from "@/content/images-de-page-2027";
import { SITE_URL } from "@/lib/site-url";

export function ImageDeLaPage({ chemin }: { chemin: string }) {
  const image = imageDeLaPage(chemin);
  if (!image) return null;
  const src = srcImageDePage(image);
  const url = `${SITE_URL}${src}`;
  const organisation = { "@id": `${SITE_URL}/#organization` };
  const taille =
    image.largeur > image.hauteur
      ? "max-w-[26rem]"
      : image.largeur === image.hauteur
        ? "max-w-[20rem]"
        : "max-w-[18rem]";
  return (
    <figure
      className={`w-full ${taille}`}
      // En ligne : les feuilles des pages remettent les marges des figures à zéro.
      style={{ margin: "2rem auto 0" }}
      data-image-de-la-page
    >
      <JsonLd
        graphe={[
          {
            "@type": "ImageObject",
            "@id": `${url}#image`,
            contentUrl: url,
            url,
            name: image.alt,
            description: image.alt,
            caption: image.legende,
            width: image.largeur,
            height: image.hauteur,
            encodingFormat: "image/webp",
            inLanguage: "fr-FR",
            representativeOfPage: false,
            creator: organisation,
            creditText: "Axion-IA.com",
          },
        ]}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- fichier statique déjà en WebP, même adresse que le plan des images */}
      <img
        src={src}
        srcSet={`/images/${image.slug}-thumb.webp 480w, ${src} ${image.largeur}w`}
        sizes="(max-width: 480px) 90vw, 416px"
        alt={image.alt}
        width={image.largeur}
        height={image.hauteur}
        loading="lazy"
        decoding="async"
        className="block h-auto w-full rounded-xl"
      />
      <figcaption className="mt-2 text-center text-[16px] leading-snug">{image.legende}</figcaption>
    </figure>
  );
}
