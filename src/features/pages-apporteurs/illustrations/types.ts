/** Types du catalogue d'illustrations (lot 0b2). `types.ts` du socle n'est pas modifié. Module pur. */

/** Données d'un dessin : toujours issues de la page (mots, déjà passés par les jetons, et nombres d'éléments). */
export interface DonneesDessin {
  mots: ReadonlyArray<string>;
  /** Nombre d'étapes, de scènes ou de cas de la page : le dessin en dépend. */
  nombre: number;
}

export type FamilleDessinee = "profil" | "metier" | "situation";

/** Couleurs permises, toutes servies par une classe de `pages-apporteurs-b2.css` (charte, aucun bleu). */
export type Teinte =
  | "paper"
  | "ivoire"
  | "sable"
  | "sable-fonce"
  | "peche"
  | "safran"
  | "or"
  | "braise"
  | "terracotta"
  | "brique"
  | "mocha"
  | "trait";

/** Les noms de dessin acceptés par famille : `controle.ts` refuse tout autre nom. */
export const CATALOGUE: Readonly<Record<FamilleDessinee, ReadonlyArray<string>>> = {
  profil: ["carnet", "table", "chemin", "magasin"],
  metier: [
    "atelier",
    "plateforme",
    "cabinet",
    "domaine",
    "magasin",
    "tournee",
    "guichet",
    "chantier",
    "immeubles",
    "studio",
  ],
  situation: ["situation"],
};

/** Les scènes des situations types. Les quatre premières servent par défaut, dans cet ordre. */
export const SCENES = [
  "siege",
  "reunion",
  "atelier",
  "quai",
  "conversation",
  "telephone",
  "accord",
  "fiche",
  "ecran",
  "relais",
  "contrat",
  "message",
  "agenda",
  "route",
  "table",
] as const;
export type NomScene = (typeof SCENES)[number];
