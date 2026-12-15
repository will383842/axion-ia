/**
 * Jeu de photos de Williams Jullin pour ses pages (lot 5). Les fichiers sont ceux de la banque
 * d'images (`williams-jullin-*`) déjà présents dans `public/images/` : aucun binaire ajouté ici.
 * Jamais de photo de collaboratrice ou de collaborateur dans ce jeu.
 *
 * Rotation stable : une page donne toujours la même photo (hash de son chemin), et deux pages
 * voisines n'ont pas toutes la même.
 */
import { createHash } from "node:crypto";

export interface PhotoFondateur {
  /** Chemin public, racine `/images/axion-ia-` (liste blanche des gabarits). */
  src: string;
  /** Texte alternatif propre à cette photo (5 à 140 caractères). */
  alt: string;
}

export const PHOTOS_FONDATEUR: readonly PhotoFondateur[] = [
  {
    src: "/images/axion-ia-williams-jullin-reunion-dirigeant.webp",
    alt: "Williams Jullin échange avec une dirigeante lors d'un rendez-vous",
  },
  {
    src: "/images/axion-ia-williams-jullin-visite-atelier-industriel-tablette.webp",
    alt: "Williams Jullin en visite dans un atelier industriel, tablette en main",
  },
  {
    src: "/images/axion-ia-williams-jullin-discussion-atelier-bureau.webp",
    alt: "Williams Jullin discute à son bureau, au cœur d'un atelier",
  },
  {
    src: "/images/axion-ia-williams-jullin-echange-atelier-ceramique.webp",
    alt: "Williams Jullin échange avec un artisan dans son atelier de céramique",
  },
  {
    src: "/images/axion-ia-williams-jullin-journee-ia-sante.webp",
    alt: "Williams Jullin pendant une journée consacrée à l'IA dans la santé",
  },
  {
    src: "/images/axion-ia-williams-jullin-plans-atelier-menuiserie.webp",
    alt: "Williams Jullin étudie des plans avec l'équipe d'une menuiserie",
  },
  {
    src: "/images/axion-ia-williams-jullin-presentation-ia-controle-qualite-industrie.webp",
    alt: "Williams Jullin présente l'IA appliquée au contrôle qualité en industrie",
  },
  {
    src: "/images/axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg",
    alt: "Portrait de Williams Jullin, fondateur d'Axion-IA.com",
  },
];

/** Photo de Williams Jullin pour une page : stable, déterminée par le chemin seul. */
export function photoFondateurPour(chemin: string): PhotoFondateur {
  const normal = chemin.split(/[?#]/)[0]!.replace(/\/+$/, "").toLowerCase() || "/";
  const n = createHash("sha256").update(normal).digest().readUInt32BE(0);
  return PHOTOS_FONDATEUR[n % PHOTOS_FONDATEUR.length]!;
}
