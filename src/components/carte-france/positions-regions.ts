/**
 * Position des treize régions métropolitaines sur la carte de France partagée, en pourcentage du cadre du tracé
 * (`FOND_FRANCE_PATH`, repère de `projeter()`). Source : maquette 37-implantations (refonte 2027), relevées sur le
 * tracé unique ; `cote` dit de quel côté du point s'écrit le nom. Module PUR.
 */
export interface PinRegion {
  slug: string;
  nom: string;
  /** % de la largeur du cadre. */
  x: number;
  /** % de la hauteur du cadre. */
  y: number;
  cote: "gauche" | "droite";
}

export const PINS_REGIONS: ReadonlyArray<PinRegion> = [
  { slug: "ile-de-france", nom: "Île-de-France", x: 47.1, y: 19.18, cote: "gauche" },
  { slug: "hauts-de-france", nom: "Hauts-de-France", x: 52.2, y: 5.51, cote: "droite" },
  { slug: "normandie", nom: "Normandie", x: 39.9, y: 14.73, cote: "gauche" },
  { slug: "bretagne", nom: "Bretagne", x: 23.3, y: 25.51, cote: "gauche" },
  { slug: "pays-de-la-loire", nom: "Pays de la Loire", x: 23.0, y: 32.84, cote: "gauche" },
  { slug: "centre-val-de-loire", nom: "Centre-Val de Loire", x: 43.8, y: 26.75, cote: "droite" },
  { slug: "grand-est", nom: "Grand Est", x: 84.0, y: 20.16, cote: "gauche" },
  {
    slug: "bourgogne-franche-comte",
    nom: "Bourgogne-Franche-Comté",
    x: 64.4,
    y: 30.78,
    cote: "droite",
  },
  { slug: "nouvelle-aquitaine", nom: "Nouvelle-Aquitaine", x: 25.7, y: 52.59, cote: "gauche" },
  { slug: "auvergne-rhone-alpes", nom: "Auvergne-Rhône-Alpes", x: 62.3, y: 43.37, cote: "droite" },
  { slug: "occitanie", nom: "Occitanie", x: 37.1, y: 62.55, cote: "gauche" },
  {
    slug: "provence-alpes-cote-d-azur",
    nom: "Provence-Alpes-Côte d’Azur",
    x: 65.0,
    y: 63.79,
    cote: "droite",
  },
  { slug: "corse", nom: "Corse", x: 92.1, y: 73.99, cote: "gauche" },
];
