import type { ReactNode } from "react";

import type { FormePoint } from "@/lib/equipe";
import type { PointZoom } from "./zoom-logique";

/** Un repère de la carte, dans le repère du tracé (`projeter()` de `src/lib/equipe/geo.ts` : 1000 × 962). */
export interface RepereCarte {
  /** Identifiant stable (clé React et `data-repere`). */
  id: string;
  x: number;
  y: number;
  /** Infobulle ET équivalent texte accessible. */
  libelle: string;
  /** `present` : plein ; `libre` : anneau pointillé ; `neutre` (défaut) : repère crème, aucune affirmation. */
  etat?: "present" | "libre" | "neutre";
  /** `false` : pas d'infobulle `<title>` (le libellé reste dans l'équivalent texte). */
  infobulle?: boolean;
  /** Lien : le repère devient cliquable. */
  href?: string;
  /** Forme (rond, carré, triangle, losange, hexagone) ; absente = disque. */
  forme?: FormePoint;
  /** Couleur de remplissage (valeur CSS, de préférence `var(--color-…)`). */
  couleur?: string;
  /** Taille en unités du tracé (défaut 44, soit ~25 px à 560 px de large). */
  taille?: number;
  /** Nom court affiché près du repère quand on zoome (par paliers, sans chevauchement). */
  nom?: string;
  /** Importance du nom : le plus fort garde sa place quand deux noms se recouvrent. */
  poids?: number;
  /** Le nom se voit dès la vue d'ensemble (le siège). */
  nomToujours?: boolean;
}

/** Le point « vous êtes ici » (épingle) et son étiquette facultative. */
export interface IciCarte {
  x: number;
  y: number;
  /** Ex. « Prénom · vous êtes ici » ; absente = épingle seule. */
  etiquette?: string;
}

export interface LegendeCarte {
  libelle: string;
  forme?: FormePoint;
  couleur?: string;
  /** Entrée « vous êtes ici » : montre l'épingle. */
  ici?: boolean;
}

export interface CompteurCarte {
  libelle: string;
  valeur: number | string;
}

export interface EncartOutreMer {
  code: string;
  nom: string;
  /** Tracé SVG dans un cadre 100 × 80. */
  silhouette: string;
  href?: string;
  present?: boolean;
  /** Points des personnes de ce territoire (rendus sous la silhouette, avec leur petite fiche). */
  points?: ReactNode;
  /** Position horizontale du territoire dans sa rangée (pour cent), à 2, 3 ou 5 colonnes : cadre la petite fiche. */
  centres?: { c2: number; c3: number; c5: number };
}

export interface ItemListeCarte {
  id: string;
  texte: string;
  href?: string;
  etat?: "present" | "libre" | "neutre";
  /** Ancre (`id`) de l'élément : cible des liens « +N » de la carte vers la liste. */
  ancre?: string;
  /** Texte réservé aux lecteurs d'écran (ex. « : déjà présent »). */
  precision?: string;
}

/** Liste visible de pastilles à côté de la carte (régions, personnes…) : elle sert aussi d'équivalent texte. */
export interface ListeCarte {
  libelle: string;
  items: ReadonlyArray<ItemListeCarte>;
}

export interface PropsCarteGenerique {
  /** Titre du dessin (lu par les lecteurs d'écran). */
  titre: string;
  reperes: ReadonlyArray<RepereCarte>;
  ici?: IciCarte | null | undefined;
  legende?: ReadonlyArray<LegendeCarte>;
  compteurs?: ReadonlyArray<CompteurCarte>;
  outreMer?: ReadonlyArray<EncartOutreMer>;
  listes?: ReadonlyArray<ListeCarte>;
  /**
   * La page porte déjà l'équivalent texte de la carte : ni listes, ni pied de panneau, ni liste cachée des repères.
   */
  sansListes?: boolean | undefined;
  /** Page qui porte les listes par ville quand la carte n'en rend pas : cible des liens « voir la liste ». */
  pageListes?: string | undefined;
  /** Conservé pour compatibilité : le format est celui du panneau de référence, il suit la largeur disponible. */
  taille?: "petite" | "moyenne" | "grande";
  /** `panneau` (défaut) : le composant porte son fond sombre ; `transparent` : posé sur une section déjà sombre. */
  fond?: "panneau" | "transparent";
  /** Dessin purement décoratif (la page porte déjà le texte à côté) : `aria-hidden`, aucun équivalent texte ajouté. */
  decoratif?: boolean;
  /** Couche posée par-dessus le dessin, dans son cadre (points de personnes et leurs petites fiches). */
  couche?: ReactNode;
  /** Feuille à rendre avec la carte (dédoublonnée par `href` quand deux cartes sont sur la page). */
  feuille?: { href: string; css: string };
  /** Personnes à regrouper quand on zoome (position réelle + lieu). Le zoom est actif sur toute carte non décorative. */
  zoom?: ReadonlyArray<PointZoom>;
  /** Contenu libre dans la colonne de droite (un lien, par exemple). */
  enPlus?: ReactNode;
  attributs?: Record<string, string>;
}
