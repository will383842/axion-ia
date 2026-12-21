/**
 * Le siège d'Axion-IA.com sur la carte de France (Grenoble) : un point DISTINCT des collaborateurs, nommé « Siège ».
 * Williams Jullin (CEO, catégorie direction) y figure : la fiche de Williams n'a pas de point propre
 * (`ficheDepuisWilliams` : `afficherSurCarte: false`), c'est le siège qui porte sa présence sur la carte.
 * Module pur : aucune base, aucun React. Une ville, un département : jamais une rue.
 */
import { FOUNDER } from "@/lib/brand";

import { projeter, type PointCarte } from "./geo";
import { REGIONS } from "@/content/regions";

export const SIEGE = {
  id: "siege",
  libelle: "Siège",
  ville: "Grenoble",
  departement: "38",
  lat: 45.1885,
  lon: 5.7245,
  responsable: {
    slug: FOUNDER.slug,
    nom: FOUNDER.fullName,
    fonction: "CEO",
    categorie: "direction" as const,
  },
} as const;

/** Position du siège dans le repère de la carte (`null` seulement si la projection refuse le point). */
export function positionSiege(): PointCarte | null {
  return projeter(SIEGE.lat, SIEGE.lon);
}

/** Phrase lue par les lecteurs d'écran et affichée en infobulle. */
export function libelleSiege(): string {
  const r = SIEGE.responsable;
  return `${SIEGE.libelle} d'Axion-IA.com, ${SIEGE.ville} : ${r.nom}, ${r.fonction}, Direction`;
}

/** Le siège figure sur une carte sans filtre, ou filtrée sur sa région ou son département. */
export function siegeDansZone(filtre?: { region?: string; departement?: string }): boolean {
  if (!filtre || (!filtre.region && !filtre.departement)) return true;
  if (filtre.departement) return filtre.departement.trim() === SIEGE.departement;
  const region = REGIONS.find((r) => r.slug === filtre.region);
  return region?.departements.includes(SIEGE.departement) ?? false;
}
