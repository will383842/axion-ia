/**
 * F2 (lot L4) : composition PURE d'un hub par type de collaborateur (`/fr/equipe/<hub_slug>`).
 *
 * Aucune lecture de base ici : la page, le plan du site et `llms.txt` passent des lignes déjà lues.
 *
 * Règle du seuil (plan F1·F2·F3, § 3) : N = fiches PUBLIÉES et INDEXABLES du type (`membresIndexablesEquipe`,
 * hors Williams et Manon).
 *  - type inactif, sans adresse de hub (repli) ou N = 0 → `absent` (hub non servi : 307) ;
 *  - N = 1 → `noindex` (page servie `noindex, follow`, hors plan du site, hors `llms.txt`, aucun lien) ;
 *  - N ≥ 2 → `indexable`.
 * Seules les fiches indexables sont montrées : la grille, la carte et l'`ItemList` disent la même chose.
 */
import { ficheDepuisMembre, type MembrePublic } from "./depuis-membre";
import { fichesCarteDepuisPoints, membresIndexablesEquipe } from "./hub";
import { fichePublique } from "./regles";
import type { PointCarteMembre } from "./collaborateurs";
import type { TypeCollaborateur } from "./types-collaborateur";
import type { FichePublique } from "./types";

/** Nombre de fiches indexables à partir duquel un hub entre dans l'index. */
export const SEUIL_HUB_INDEXABLE = 2;

export type EtatHubType = "absent" | "noindex" | "indexable";

export interface HubType {
  readonly type: TypeCollaborateur;
  /** Adresse du hub (`/fr/equipe/<hubSlug>`). */
  readonly hubSlug: string;
  readonly etat: EtatHubType;
  /** Fiches montrées (indexables seulement), dans l'ordre de la liste publique. */
  readonly fiches: ReadonlyArray<FichePublique>;
  /** Fiches placées sur la carte (indexables ET `showOnMap` avec un lieu). */
  readonly fichesCarte: ReadonlyArray<FichePublique>;
  /** N : nombre de fiches indexables du type. */
  readonly total: number;
  /** Dernière publication ou modification d'une fiche montrée ; `null` si aucune. */
  readonly derniereMaj: Date | null;
}

export function etatDuHub(
  type: Pick<TypeCollaborateur, "actif" | "hubSlug">,
  n: number,
): EtatHubType {
  if (!type.actif || !type.hubSlug || n <= 0) return "absent";
  return n >= SEUIL_HUB_INDEXABLE ? "indexable" : "noindex";
}

export function composerHubType(
  type: TypeCollaborateur,
  membres: ReadonlyArray<MembrePublic>,
  points: ReadonlyArray<PointCarteMembre> = [],
  logoPhoto: boolean = false,
): HubType {
  const duType = membres.filter((m) => m.category === type.slug);
  const indexables = type.actif && type.hubSlug ? membresIndexablesEquipe(duType) : [];
  const fiches: FichePublique[] = [];
  let derniereMaj: Date | null = null;
  for (const m of indexables) {
    const { fiche, contenu } = ficheDepuisMembre(m, { logoPhoto });
    const base = fichePublique(fiche);
    if (!base || base.slug !== m.slug) continue;
    const ligne = base.categorie === "apporteur" ? undefined : contenu.v2?.intitule?.trim();
    fiches.push(ligne ? { ...base, ligneCarte: ligne } : base);
    for (const d of [m.publishedAt, m.updatedAt]) {
      if (d && (!derniereMaj || d > derniereMaj)) derniereMaj = d;
    }
  }
  const montres = new Set(fiches.map((f) => f.slug));
  const fichesCarte = fichesCarteDepuisPoints(
    points.filter((p) => montres.has(p.slug)),
    indexables,
    logoPhoto,
  );
  return {
    type,
    hubSlug: type.hubSlug ?? "",
    etat: etatDuHub(type, fiches.length),
    fiches,
    fichesCarte,
    total: fiches.length,
    derniereMaj,
  };
}

/** Hubs INDEXABLES (N ≥ 2) parmi des types : l'unique filtre du plan du site, de `llms.txt` et des liens. */
export function hubsIndexables(
  types: ReadonlyArray<TypeCollaborateur>,
  membres: ReadonlyArray<MembrePublic>,
  logoPhoto: boolean = false,
): HubType[] {
  return types
    .map((t) => composerHubType(t, membres, [], logoPhoto))
    .filter((h) => h.etat === "indexable");
}
