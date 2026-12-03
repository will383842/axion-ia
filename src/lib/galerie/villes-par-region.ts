/**
 * Hub `/galerie`, lot L5 : les images de villes rangées par région. Fonction PURE (aucune base).
 *
 * - le slug de la ville passe par `slugVilleImage` (même règle que l'indexation des fiches) ;
 * - la région vient de `@/content/villes/core` (données INSEE), jamais de `targetRegion`, dont le
 *   remplissage en base n'est pas garanti ;
 * - GRENOBLE EST RETIRÉE ICI, par une règle unique : elle ne paraît que sur sa propre fiche ;
 * - les régions suivent l'ordre du site (`REGIONS`).
 */
import { REGIONS } from "@/content/regions";
import { getVilleCore } from "@/content/villes/core";
import { slugVilleImage, villeImageIndexable } from "@/server/image-bank/indexabilite";

/** Régions qui ont au moins une image de ville (liste fermée ; contrôlée contre la graine). */
export const REGIONS_AVEC_VILLES: ReadonlyArray<string> = [
  "ile-de-france",
  "auvergne-rhone-alpes",
  "provence-alpes-cote-d-azur",
  "occitanie",
  "nouvelle-aquitaine",
  "hauts-de-france",
  "grand-est",
  "pays-de-la-loire",
  "bretagne",
  "normandie",
  "bourgogne-franche-comte",
  "centre-val-de-loire",
];

export function estRegionConnue(slug: string): boolean {
  return REGIONS_AVEC_VILLES.includes(slug);
}

export function nomRegion(slug: string): string | null {
  return REGIONS.find((r) => r.slug === slug)?.nameFr ?? null;
}

export function prefectureRegion(slug: string): string | null {
  return REGIONS.find((r) => r.slug === slug)?.prefecture ?? null;
}

export interface ImageDeVille {
  /** Slug de la fiche image (traduction de la langue affichée). */
  slug: string;
  targetCity: string | null;
  geoPlacename: string | null;
  module: string | null;
}

export interface VilleRangee {
  slugVille: string;
  nom: string;
  nbImages: number;
  /** Fiche vers laquelle pointe le lien : la première image de la ville. */
  ficheSlug: string;
  /** Vrai si la fiche est indexable : sinon le lien reste simple, sans vignette. */
  indexable: boolean;
}

export interface RegionRangee {
  region: string;
  nom: string;
  villes: VilleRangee[];
  /** Slug de l'image d'illustration (première image d'une ville indexable), ou `null`. */
  vignette: string | null;
}

export function estGrenoble(image: Pick<ImageDeVille, "slug" | "targetCity" | "geoPlacename">) {
  return /grenobl/i.test(`${image.slug} ${image.targetCity ?? ""} ${image.geoPlacename ?? ""}`);
}

/** Région d'une image de ville, ou `null` (ville inconnue des données ou Grenoble). */
export function regionDeImage(image: ImageDeVille): string | null {
  if (estGrenoble(image)) return null;
  const slug = slugVilleImage(image);
  return (slug && getVilleCore(slug)?.region) || null;
}

export function villesParRegion(images: ReadonlyArray<ImageDeVille>): RegionRangee[] {
  const parRegion = new Map<string, Map<string, VilleRangee>>();
  for (const image of images) {
    if (image.module !== "ville") continue;
    const region = regionDeImage(image);
    const slugVille = slugVilleImage(image);
    if (!region || !slugVille) continue;
    const villes = parRegion.get(region) ?? new Map<string, VilleRangee>();
    const existante = villes.get(slugVille);
    if (existante) {
      existante.nbImages += 1;
    } else {
      villes.set(slugVille, {
        slugVille,
        nom: getVilleCore(slugVille)?.nameFr ?? slugVille,
        nbImages: 1,
        ficheSlug: image.slug,
        indexable: villeImageIndexable(image),
      });
    }
    parRegion.set(region, villes);
  }
  return REGIONS.filter((r) => parRegion.has(r.slug)).map((r) => {
    const villes = [...(parRegion.get(r.slug) as Map<string, VilleRangee>).values()].sort((a, b) =>
      a.nom.localeCompare(b.nom, "fr"),
    );
    return {
      region: r.slug,
      nom: r.nameFr,
      villes,
      vignette: villes.find((v) => v.indexable)?.ficheSlug ?? null,
    };
  });
}

/** « Paris (5 images) » pour plusieurs images, « Lyon » pour une seule. */
export function libelleVille(v: Pick<VilleRangee, "nom" | "nbImages">): string {
  return v.nbImages > 1 ? `${v.nom} (${v.nbImages} images)` : v.nom;
}
