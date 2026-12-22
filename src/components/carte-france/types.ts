import type { ReactNode } from "react";

import type { FormePoint } from "@/lib/equipe";
import type { EtiquetteVille, PointZoom } from "./zoom-logique";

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
  /** Position horizontale du territoire dans sa rangée (pour cent), à 3 puis à 5 colonnes : cadre la petite fiche. */
  centres?: { c3: number; c5: number };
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
   * Largeur du dessin SEUL (carte sans compteur, légende ni liste) : petite 22 rem, moyenne 35 rem, grande 40 rem
   * (défaut). Dès que la carte porte du texte, elle prend le format de référence (panneau large) et l'ignore.
   */
  taille?: "petite" | "moyenne" | "grande";
  /** `panneau` (défaut) : le composant porte son fond sombre ; `transparent` : posé sur une section déjà sombre. */
  fond?: "panneau" | "transparent";
  /** Dessin purement décoratif (la page porte déjà le texte à côté) : `aria-hidden`, aucun équivalent texte ajouté. */
  decoratif?: boolean;
  /** Couche posée par-dessus le dessin, dans son cadre (points de personnes et leurs petites fiches). */
  couche?: ReactNode;
  /** Feuille à rendre avec la carte (dédoublonnée par `href` quand deux cartes sont sur la page). */
  feuille?: { href: string; css: string };
  /** Personnes zoomables (position de leur ville + lieu) : regroupées en couronnes et pastilles quand on zoome. */
  zoom?: ReadonlyArray<PointZoom>;
  /** Noms de villes montrés en zoomant (siège, grandes villes, villes d'un repère). */
  etiquettes?: ReadonlyArray<EtiquetteVille>;
  /** Intitulé du volet des listes (ex. « Voir les 13 régions et les 8 personnes »). */
  resumeListes?: string;
  /** Contenu libre dans la colonne de texte, sous la légende (un lien, par exemple). */
  enPlus?: ReactNode;
  attributs?: Record<string, string>;
}
