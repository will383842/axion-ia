/** L'image propre à la page (infographie) : une vraie image, trouvable par les moteurs. */
import { avecEspacesInsecables } from "@/lib/cas-concrets/typographie";

import { imageDuGuide } from "../images/image-page";

export function Infographie({ slug }: { slug: string }) {
  const image = imageDuGuide(slug);
  if (!image) return null;
  return (
    <figure className="aa-infographie">
      <div className="p27-in">
        {/* eslint-disable-next-line @next/next/no-img-element -- pages sans module client : une image simple, déjà légère */}
        <img
          src={image.chemin}
          alt={image.alt}
          width={image.largeur}
          height={image.hauteur}
          loading="lazy"
          decoding="async"
        />
        <figcaption>{avecEspacesInsecables(image.legende)}</figcaption>
      </div>
    </figure>
  );
}
