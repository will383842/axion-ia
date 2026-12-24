/**
 * Grenoble n'est pas mise en avant sur la fiche d'une autre ville : filtre des
 * « images similaires » de la page `/galerie/[slug]`. Le hub `/galerie`, lui, la
 * liste comme toute autre ville. Lecture seule.
 */
import { estFicheGrenoble } from "@/server/image-bank/utils/forbidden-claims";

const GRENOBLE = /grenobl/i;

interface ImageLiee {
  targetCity: string | null;
  geoPlacename: string | null;
  translations: ReadonlyArray<{ languageCode: string; slug: string; title: string }>;
}

interface FicheAffichee {
  slug: string;
  targetCity: string | null;
  geoPlacename: string | null;
}

export function sansGrenobleHorsSaFiche<T extends ImageLiee>(
  related: T[],
  image: FicheAffichee,
): T[] {
  const ville = image.targetCity ?? image.geoPlacename;
  if (estFicheGrenoble({ slug: image.slug, ville })) return related;
  return related.filter(
    (liee) =>
      !GRENOBLE.test(liee.targetCity ?? "") &&
      !GRENOBLE.test(liee.geoPlacename ?? "") &&
      !liee.translations.some(
        (t) => GRENOBLE.test(t.slug) || (t.languageCode === "fr" && GRENOBLE.test(t.title)),
      ),
  );
}
