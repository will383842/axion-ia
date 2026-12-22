/**
 * Types du module « équipe » (module PUR : aucun accès base, aucun React).
 *
 * `FicheCollaborateur` est la vue brute, côté serveur seulement : elle peut
 * porter un nom de famille. Ce qui part vers une page est `FichePublique`
 * (cf. `regles.ts`), qui ne le porte jamais.
 */

export const CATEGORIES_IDS = [
  "direction",
  "apporteur",
  "developpeur",
  "specialiste-ia",
  "partenaire",
] as const;

export type Categorie = (typeof CATEGORIES_IDS)[number];

/** Forme du point sur la carte : elle porte l'information, la couleur la redouble. */
export type FormePoint = "rond" | "carre" | "triangle" | "losange" | "hexagone";

/** Accords : « f » elle, « m » il, « n » tournures neutres. */
export type Accord = "f" | "m" | "n";

export interface PhotoCollaborateur {
  src: string;
  largeur: number;
  hauteur: number;
  alt: string;
  /** Date (ISO) du consentement. Sans elle, la photo n'existe pas : avatar. */
  consentementLe?: string | null;
  /**
   * Variantes à adresse lisible (`/equipe/photo/…`), posées pour les collaborateurs du réseau.
   * `webp` / `avif` : `srcset` « url 640w, url 1024w » (portrait 4:5) ; `carre256*` : carré 256 px.
   */
  variantes?: {
    webp: string;
    avif: string;
    carre256: string;
    carre256Avif: string;
  };
}

export interface MetierCollaborateur {
  id: string;
  nom: string;
}

export interface ParcoursCollaborateur {
  /** Faits datés fournis par la personne (une année au moins). */
  avant?: ReadonlyArray<{ annee: number; libelle: string }>;
  chezAxionDepuis?: number;
  /** Attestations réelles seulement. */
  attestations?: ReadonlyArray<string>;
}

export interface FicheCollaborateur {
  slug: string;
  categorie: Categorie;
  /** Prénom SEUL. Jamais de nom de famille dans ce champ. */
  prenom: string;
  /** Nom complet : ignoré sauf pour le dirigeant principal. */
  nomComplet?: string;
  estDirigeantPrincipal: boolean;
  accord: Accord;
  fonction: string;
  reponseQui: string;
  ville?: string;
  /** Code département (« 38 », « 2A », « 974 »…). */
  departement?: string;
  afficherSurCarte: boolean;
  photo?: PhotoCollaborateur | null;
  metiers?: ReadonlyArray<MetierCollaborateur>;
  parcours?: ParcoursCollaborateur | null;
  citations?: ReadonlyArray<string>;
  /** Nombre de publications signées. */
  publications?: number;
}

/** Ce qu'une page a le droit de recevoir : aucun nom de famille, aucune clé « nomComplet ». */
export type FichePublique = Omit<FicheCollaborateur, "nomComplet" | "prenom"> & {
  /** Nom affiché (prénom seul, sauf dirigeant principal). */
  nom: string;
  initiales: string;
  /** Une ligne pour la petite fiche de la carte (l'intitulé en vigueur de la personne) ; absente sans réponse. */
  ligneCarte?: string;
  /**
   * Contrat contresigné depuis moins de 60 jours (règle unique : `nouvel-arrivant.ts`), calculé côté serveur.
   * Booléen seulement : la date ne part jamais vers le navigateur. Absent = faux.
   */
  nouvelArrivant?: boolean;
  /**
   * Page PROVISOIRE (noindex) : point de carte seulement. Posé par la source de la carte ; une page provisoire
   * n'entre JAMAIS dans un `ItemList` JSON-LD ni dans le plan du site. Absent = faux.
   */
  provisoire?: boolean;
  /**
   * Rôle créé en console (type de collaborateur hors des cinq catégories du code) : couleur, forme et légende
   * propres sur la carte. Absent = la catégorie du code décide. Aucune donnée personnelle.
   */
  roleOuvert?: RoleOuvertCarte;
};

export interface RoleOuvertCarte {
  slug: string;
  libelle: string;
  libellePluriel: string;
  /** Jeton de la charte (liste fermée de `JETONS_TYPE`). */
  jeton: string;
  forme: FormePoint;
}

export interface Lieu {
  ville?: string | null;
  departement?: string | null;
}

export interface Coordonnees {
  lat: number;
  lon: number;
  /** Précision : la ville, ou à défaut le chef-lieu du département. */
  precision: "ville" | "departement";
}
