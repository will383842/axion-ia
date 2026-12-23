/**
 * Pages de cas concrets (`/fr/cas-concrets/<slug>`) comparées par la garde de doublon (GEO-H).
 *
 * Source : le catalogue et les contenus enrichis de `src/content/cas-concrets/`. Leur chargeur
 * (`src/lib/cas-concrets/chargeur.ts`) porte `server-only` et pèse 2 Mo : le worker, qui tourne
 * hors de Next, ne peut pas l'importer. On lit donc un index léger, GÉNÉRÉ depuis ces fichiers
 * (`pages-cas-concrets.generated.ts`). Un test échoue si l'index ne suit plus sa source :
 * `pnpm tsx scripts/content-gen/generer-index-cas-concrets.ts` le refait.
 *
 * Tout le catalogue compte, même les cas dont la vague n'est pas encore en ligne : un article écrit
 * aujourd'hui sur le même sujet concurrencerait la page le jour de sa sortie. Module PUR.
 */

import { INDEX_CAS_CONCRETS } from "./pages-cas-concrets.generated";

export interface EntreeIndexCas {
  readonly slug: string;
  /** Titre du cas, titre réécrit et question principale (H1 de la page enrichie), sans répétition. */
  readonly titres: ReadonlyArray<string>;
}

/** Champs lus dans le catalogue. */
export interface CasSource {
  readonly id: string;
  readonly slug: string;
  readonly titre: string;
}

/** Champs lus dans un contenu enrichi. */
export interface EnrichiSource {
  readonly id: string;
  readonly titre_question: string;
  readonly textes_reecrits?: { readonly titre?: string };
}

/**
 * Index à écrire. Les petites questions en bas de page (« Qui tient les informations à jour ? »)
 * n'y sont pas : ce ne sont pas des sujets d'article.
 */
export function construireIndexCasConcrets(
  catalogue: ReadonlyArray<CasSource>,
  enrichis: ReadonlyArray<EnrichiSource>,
): EntreeIndexCas[] {
  const parId = new Map(enrichis.map((e) => [e.id, e]));
  return catalogue.map((c) => {
    const e = parId.get(c.id);
    const titres = [c.titre, e?.textes_reecrits?.titre, e?.titre_question];
    return {
      slug: c.slug,
      titres: [...new Set(titres.filter((t): t is string => t !== undefined && t.length > 0))],
    };
  });
}

export interface PageCasConcret {
  readonly titre: string;
  /**
   * Toujours "" : mesuré sur la liste 2027, lire le slug écarterait 11 sujets distincts sur 200
   * (« Faire son rapprochement bancaire plus vite » à cause d'un slug qui contient ces deux mots).
   */
  readonly slug: "";
  /** Slug réel, pour le détail affiché seulement. */
  readonly slugReel: string;
  readonly genre: "cas_concret";
}

const PAGES: ReadonlyArray<PageCasConcret> = INDEX_CAS_CONCRETS.flatMap((c) =>
  c.titres.map((titre) => ({
    titre,
    slug: "" as const,
    slugReel: c.slug,
    genre: "cas_concret" as const,
  })),
);

/** Une entrée par titre ou question principale de chaque page de cas. */
export function pagesCasConcrets(): ReadonlyArray<PageCasConcret> {
  return PAGES;
}
