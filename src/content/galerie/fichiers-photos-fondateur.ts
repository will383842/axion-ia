/**
 * Fichiers du fondateur servis ou téléchargeables HORS des lots de `docs/image-bank` : vignettes des
 * portraits de la galerie et photos de l'espace presse. `scripts/image-bank/crediter-lots.mts` y écrit
 * la mention « tous droits réservés, usage de presse et de citation autorisé ».
 * Chemin sous `public/`, puis page à citer sous `https://axion-ia.com/fr/`.
 */
const PORTRAITS = {
  "bord-de-mer": "williams-jullin-portrait-au-bord-de-la-mer",
  bureau: "williams-jullin-portrait-a-son-bureau",
  "chemise-noire": "williams-jullin-portrait-en-chemise-noire",
  "muret-de-pierre": "williams-jullin-portrait-pres-d-un-muret-de-pierre",
} as const;

export const FICHIERS_PHOTOS_FONDATEUR: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    [
      ...Object.values(PORTRAITS),
      "williams-jullin-portrait-sur-une-terrasse",
      "williams-jullin-entretien-en-etablissement-de-sante",
      "williams-jullin-reunion-de-travail-en-salle-de-reunion",
    ].map((slug) => [`images/${slug}-thumb.webp`, `galerie/${slug}`]),
  ),
  ...Object.fromEntries(
    Object.entries(PORTRAITS).flatMap(([nom, slug]) =>
      [".webp", "-hd.jpg"].map((s) => [
        `images/presse/portrait-fondateur-axion-ia-${nom}${s}`,
        `galerie/${slug}`,
      ]),
    ),
  ),
  "images/axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg": "equipe/williams",
};
