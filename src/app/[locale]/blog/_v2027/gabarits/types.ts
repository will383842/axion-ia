import type { ReactNode } from "react";
import type { Releve } from "@/server/content-gen/blog/charger-releve";

export type BlocCorps2027 =
  { type: "html"; html: string } | { type: "noeud"; cle: string; noeud: ReactNode };

export interface EntreeGabarit2027 {
  html: string;
  titre: string;
  categorySlug: string | null;
  villeNom: string | null;
  releve?: Releve | null;
  pageUrl: string;
  /** Questions de la FAQ que la page affiche sous le corps (champ FAQ), dans l'ordre. */
  faqAffichee?: ReadonlyArray<string>;
}

export interface SortieGabarit2027 {
  /** Les blocs "html" sont rendus en `.bl-prose`. Un `<h2 data-plat>` reste un titre simple (jamais replié). */
  blocs: ReadonlyArray<BlocCorps2027>;
  /**
   * ItemList, DefinedTerm, HowTo, Place… Contrat de fusion, tenu par `fusionnerJsonLd2027` :
   * un nœud qui porte l'`@id` d'un nœud déjà présent dans le graphe (le `BlogPosting`
   * `<pageUrl>#article` de Cas et de Chiffres) est un FRAGMENT à fusionner dans ce nœud par
   * `@id`, jamais à ajouter tel quel (il ferait un second `BlogPosting`, sans `headline`).
   * Les nœuds sans `@context` sont insérés dans le `@graph` de la page, qui le porte déjà.
   */
  jsonLdEnPlus: ReadonlyArray<Record<string, unknown>>;
  /** Clé de la feuille de `public/refonte/pages/`, ex. « blog-gabarit-selection ». */
  feuille: string | null;
  /**
   * Indice dans `blocs` AVANT lequel s'insère l'encart du milieu (en blocs, pas en sections).
   * Lu par `corps-gabarit.tsx`. La coupe tombe toujours avant un `num-section` : ne jamais séparer
   * un `num-section` de son `<h2>`.
   */
  pointEncart?: number;
  systemeInterdit?: boolean;
  sansSommaire?: boolean;
  /** L'article ne tient pas la promesse de l'étiquette (rien à comparer, aucune option). */
  sansPastille?: boolean;
  /** La grille pointe vers la FAQ affichée par la page : chaque question y porte `faq-q-N`. */
  ancresFaq?: boolean;
}

export type PreparerGabarit2027 = (e: EntreeGabarit2027) => SortieGabarit2027;
