/**
 * Encarts d'outre-mer de la carte de France (G10).
 *
 * Les cinq départements d'outre-mer (971 à 974, 976) ont leur silhouette (cadre 100 × 80, tracé IGN du socle
 * `@/lib/carte-france/trace-outre-mer`) et un lien vers la page de leur région ; les collectivités qui n'ont ni
 * département ni page propre sont une liste de territoires. Les noms, codes et rattachements viennent du référentiel
 * unique (`@/lib/carte-france/referentiel`) : rien n'est écrit ici. Module PUR.
 */
import {
  COLLECTIVITES_OUTRE_MER_REF,
  DEPARTEMENTS_REF,
  type CodeCollectiviteRef,
} from "@/lib/carte-france/referentiel";
import { TRACE_OUTRE_MER } from "@/lib/carte-france/trace-outre-mer";

export interface TerritoireDrom {
  /** Code de département (clé de `CODES_OUTRE_MER`). */
  code: "971" | "972" | "973" | "974" | "976";
  /** Slug de la région (`REGIONS[].slug`) : la page `/fr/implantations/<slug>`. */
  region: string;
  nom: string;
  /** Silhouette dans un cadre 100 × 80. */
  silhouette: string;
}

export const TERRITOIRES_DROM: ReadonlyArray<TerritoireDrom> = DEPARTEMENTS_REF.filter(
  (d) => d.type === "drom",
).map((d) => ({
  code: d.code as TerritoireDrom["code"],
  region: d.region,
  nom: d.nom,
  silhouette: TRACE_OUTRE_MER[d.code] ?? "",
}));

/** Collectivités d'outre-mer sans contour ni page propre : un lien vers l'index des implantations, et un point listé si quelqu'un y travaille. */
export const COLLECTIVITES_OUTRE_MER = COLLECTIVITES_OUTRE_MER_REF;

export type CodeCollectivite = CodeCollectiviteRef;

/** Lien d'une collectivité : l'index des implantations (aucune page régionale n'existe pour elles). */
export const cheminCollectivite = (): string => "/fr/implantations";

/** Page de la région d'un territoire (existe pour les cinq DROM), page du département en second lien. */
export const cheminRegionDrom = (t: TerritoireDrom): string => `/fr/implantations/${t.region}`;
