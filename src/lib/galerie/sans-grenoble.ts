/**
 * Grenoble n'est jamais montrée sur la fiche d'une autre ville : filtre des
 * « images similaires » de la page `/galerie/[slug]`. Lecture seule.
 */
import { estFicheGrenoble } from "@/server/image-bank/utils/forbidden-claims";

const GRENOBLE = /grenobl/i;

interface ImageLiee {
  targetCity: string | null;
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
      !liee.translations.some(
        (t) => GRENOBLE.test(t.slug) || (t.languageCode === "fr" && GRENOBLE.test(t.title)),
      ),
  );
}

/**
 * Hub `/galerie` : Grenoble n'apparaît que sur sa propre fiche. Fragment `AND`
 * de `buildWhere` : ni la ville, ni le lieu, ni un slug ou titre FR ne contiennent
 * « grenobl ». Les champs nuls passent (une absence de ville n'est pas Grenoble).
 */
export function exclureGrenobleDuHub() {
  const contient = { contains: "grenobl", mode: "insensitive" as const };
  return [
    { OR: [{ targetCity: null }, { NOT: { targetCity: contient } }] },
    { OR: [{ geoPlacename: null }, { NOT: { geoPlacename: contient } }] },
    {
      translations: {
        none: { OR: [{ slug: contient }, { languageCode: "fr", title: contient }] },
      },
    },
  ];
}
