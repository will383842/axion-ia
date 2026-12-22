/**
 * Photos du fondateur proposées à la presse (décision du propriétaire, 21/12/2026) : téléchargeables ET
 * trouvables dans Google Images. Ce sont des COPIES sous `public/images/presse/`, à noms descriptifs qui ne
 * commencent ni par `williams-jullin-` ni par `axion-ia-williams-jullin-`. Aucun `noindex` : toutes les
 * photos du fondateur sont visibles sur Google (décision du 21/12/2026 au soir).
 * Le portrait officiel (veste beige) reste dans sa section propre ; il n'est pas répété ici.
 * Tous droits réservés, sans autorisation de presse ajoutée (décision du 22/12/2026) : mentions légales.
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
  "Photos © Axion-IA.com, tous droits réservés : leur reproduction demande notre accord écrit préalable";
export const MENTION_PHOTOS_PRESSE_EN =
  "Photos © Axion-IA.com, all rights reserved: reproduction requires our prior written consent";

export const PHOTOS_PRESSE_FONDATEUR: ReadonlyArray<PhotoPressFondateur> = [
  {
    src: "/images/presse/portrait-fondateur-axion-ia-muret-de-pierre.webp",
    telechargement: "/images/presse/portrait-fondateur-axion-ia-muret-de-pierre-hd.jpg",
    largeur: 800,
    hauteur: 800,
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise bleu clair, accoudé à un muret de pierre",
    legende:
      "Williams Jullin, fondateur d'Axion-IA.com, chemise bleu clair, accoudé à un muret de pierre",
  },
  {
    src: "/images/presse/portrait-fondateur-axion-ia-chemise-noire.webp",
    telechargement: "/images/presse/portrait-fondateur-axion-ia-chemise-noire-hd.jpg",
    largeur: 800,
    hauteur: 800,
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise sombre, collines en arrière-plan",
    legende: "Williams Jullin, fondateur d'Axion-IA.com, chemise sombre, collines en arrière-plan",
  },
  {
    src: "/images/presse/portrait-fondateur-axion-ia-bureau.webp",
    telechargement: "/images/presse/portrait-fondateur-axion-ia-bureau-hd.jpg",
    largeur: 800,
    hauteur: 800,
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise blanche, assis à son bureau",
    legende: "Williams Jullin, fondateur d'Axion-IA.com, chemise blanche, assis à son bureau",
  },
  {
    src: "/images/presse/portrait-fondateur-axion-ia-bord-de-mer.webp",
    telechargement: "/images/presse/portrait-fondateur-axion-ia-bord-de-mer-hd.jpg",
    largeur: 800,
    hauteur: 800,
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise bleu clair, au bord de la mer",
    legende: "Williams Jullin, fondateur d'Axion-IA.com, chemise bleu clair, au bord de la mer",
  },
];
