/**
 * Types de résultats enrichis ATTENDUS par adresse (N13). PUR : aucune lecture, aucune écriture.
 *
 * Deux types sont suivis (les deux rapports « Améliorations » de la Search Console concernés) :
 * - `fil` : « Fils d'Ariane » — attendu sur toute page indexable, sauf l'accueil ;
 * - `offre` : « Offres d'emploi » — attendu sur une offre explicitement ouverte et sur
 *   `/fr/devenir-commercial-ia` ; jamais attendu hors des offres. Sur toute autre page
 *   `/carrieres/<offre>` (vivier compris, qui porte aussi un JobPosting depuis N0b), le chemin seul ne
 *   dit pas si une annonce est due : AUCUN attendu (`null`), même règle que la garde N11.
 *
 * Une adresse dont l'état attendu est inconnu (absente de l'inventaire) n'a AUCUN attendu : on ne dit
 * jamais « absent alors qu'attendu » sans le savoir.
 */
import { SLUGS_OFFRES_OUVERTES } from "@/lib/careers/offre-ouverte";
import { annonceAttendue } from "@/server/seo-pilotage/controle-publication/attendus";

export const TYPES_SUIVIS = ["fil", "offre"] as const;
export type TypeSuivi = (typeof TYPES_SUIVIS)[number];

/** Libellé de Google (`richResultType`) → type suivi ; `null` si le type n'est pas suivi. */
export function typeSuiviDepuisLibelle(libelle: string): TypeSuivi | null {
  if (/breadcrumb|fil d'ariane/i.test(libelle)) return "fil";
  if (/job\s*posting|offre d'emploi|annonce d'emploi/i.test(libelle)) return "offre";
  return null;
}

/** `null` pour un type = aucune comparaison possible sur ce chemin. */
export type Attendus = Readonly<Record<TypeSuivi, boolean | null>>;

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
  const annonce = annonceAttendue(p, ouvertes);
  const offre = annonce ?? (/^\/(?:fr|en)\/carrieres\/[^/]+$/.test(p) ? null : false);
  return { fil, offre };
}
