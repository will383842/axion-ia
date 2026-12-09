/**
 * Types de résultats enrichis ATTENDUS par adresse (N13). PUR : aucune lecture, aucune écriture.
 *
 * Deux types sont suivis (les deux rapports « Améliorations » de la Search Console concernés) :
 * - `fil` : « Fils d'Ariane » — attendu sur toute page indexable, sauf l'accueil ;
 * - `offre` : « Offres d'emploi » — attendu seulement sur une offre ouverte (`SLUGS_OFFRES_OUVERTES`)
 *   et sur `/fr/devenir-commercial-ia`. Un vivier n'en porte pas (règle du plan N ; si la décision sur
 *   les viviers change — PR N0b —, c'est ICI qu'il faut l'adapter).
 *
 * Une adresse dont l'état attendu est inconnu (absente de l'inventaire) n'a AUCUN attendu : on ne dit
 * jamais « absent alors qu'attendu » sans le savoir.
 */
import { SLUGS_OFFRES_OUVERTES } from "@/lib/careers/offre-ouverte";

export const TYPES_SUIVIS = ["fil", "offre"] as const;
export type TypeSuivi = (typeof TYPES_SUIVIS)[number];

/** Libellé de Google (`richResultType`) → type suivi ; `null` si le type n'est pas suivi. */
export function typeSuiviDepuisLibelle(libelle: string): TypeSuivi | null {
  if (/breadcrumb|fil d'ariane/i.test(libelle)) return "fil";
  if (/job\s*posting|offre d'emploi|annonce d'emploi/i.test(libelle)) return "offre";
  return null;
}

export type Attendus = Readonly<Record<TypeSuivi, boolean>>;

const estAccueil = (chemin: string): boolean =>
  /^\/(?:fr|en)?\/?$/.test(chemin.split("?")[0] ?? "");

/**
 * Types attendus pour un chemin (avec ou sans requête) selon son état attendu (inventaire K4).
 * `null` = inconnu : aucune comparaison possible.
 */
export function attendusPourChemin(
  chemin: string,
  etatAttendu: string | null | undefined,
  ouvertes: ReadonlySet<string> = SLUGS_OFFRES_OUVERTES,
): Attendus | null {
  if (!etatAttendu || etatAttendu === "a_classer") return null;
  if (etatAttendu !== "indexable") return { fil: false, offre: false };
  const p = (chemin.split("?")[0] ?? "").replace(/(.)\/+$/, "$1");
  const fil = !estAccueil(p);
  const m = /^\/(?:fr|en)\/carrieres\/([^/]+)$/.exec(p);
  const offre =
    /^\/(?:fr|en)\/devenir-commercial-ia$/.test(p) || (m ? ouvertes.has(m[1] as string) : false);
  return { fil, offre };
}
