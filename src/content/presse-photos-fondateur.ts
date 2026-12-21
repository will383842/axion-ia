/**
 * Photos du fondateur proposées à la presse (décision du propriétaire, 21/12/2026) : téléchargeables ET
 * trouvables dans Google Images. Ce sont des COPIES sous `public/images/presse/`, à noms descriptifs qui ne
 * commencent ni par `williams-jullin-` ni par `axion-ia-williams-jullin-` : les fiches galerie restent hors
 * Google (`photos-fondateur-hors-google.ts`), ces fichiers n'ont donc pas de `noindex`.
 * Le portrait officiel (veste beige) reste dans sa section propre ; il n'est pas répété ici.
 * Consommé par la page presse (refonte allumée et éteinte) et par le plan d'images `images-equipe.xml`.
 */
export interface PhotoPressFondateur {
  /** Fichier servi (vignette ET téléchargement). */
  src: string;
  /** Fichier de la version haute définition, quand elle diffère. */
  telechargement: string;
  largeur: number;
  hauteur: number;
  alt: string;
  legende: string;
}

export const MENTION_PHOTOS_PRESSE =
  "Libre d'utilisation pour un article de presse, en citant Axion-IA.com";
export const MENTION_PHOTOS_PRESSE_EN = "Free to use for a press article, crediting Axion-IA.com";

export const PHOTOS_PRESSE_FONDATEUR: ReadonlyArray<PhotoPressFondateur> = [
  {
    src: "/images/presse/portrait-fondateur-axion-ia-muret-de-pierre.webp",
    telechargement: "/images/presse/portrait-fondateur-axion-ia-muret-de-pierre-hd.jpg",
    largeur: 800,
    hauteur: 800,
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise bleu clair, accoudé à un muret de pierre",
    legende: "Chemise bleu clair, muret de pierre",
  },
  {
    src: "/images/presse/portrait-fondateur-axion-ia-chemise-noire.webp",
    telechargement: "/images/presse/portrait-fondateur-axion-ia-chemise-noire-hd.jpg",
    largeur: 800,
    hauteur: 800,
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise sombre, collines en arrière-plan",
    legende: "Chemise sombre, collines",
  },
  {
    src: "/images/presse/portrait-fondateur-axion-ia-bureau.webp",
    telechargement: "/images/presse/portrait-fondateur-axion-ia-bureau-hd.jpg",
    largeur: 800,
    hauteur: 800,
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise blanche, assis à son bureau",
    legende: "Au bureau, chemise blanche",
  },
  {
    src: "/images/presse/portrait-fondateur-axion-ia-bord-de-mer.webp",
    telechargement: "/images/presse/portrait-fondateur-axion-ia-bord-de-mer-hd.jpg",
    largeur: 800,
    hauteur: 800,
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise bleu clair, au bord de la mer",
    legende: "Bord de mer",
  },
  {
    src: "/images/presse/portrait-fondateur-axion-ia-terrasse.webp",
    telechargement: "/images/presse/portrait-fondateur-axion-ia-terrasse-hd.jpg",
    largeur: 800,
    hauteur: 800,
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise vert sauge, sur une terrasse",
    legende: "Terrasse, chemise vert sauge",
  },
];
