// Statut d'une offre /carrieres : indépendant, ouverte ou vivier (décision de Will, 29/12/2026).
//
// Google Emploi est gardé : toute offre publiée, non pourvue, non archivée, tier 1 et non expirée
// reste une ANNONCE (JSON-LD JobPosting). Une offre en vivier le DIT clairement, avec la même phrase
// sur la fiche, dans la FAQ, sur la page de candidature et au début de la description du balisage
// (règle Google for Jobs : le balisage dit la même chose que la page).
// Exception : les offres ouvertes aux freelances et indépendants, dont les textes ne changent pas.
// La page vivier reste au plan du site des offres et reçoit URL_UPDATED à la publication.
//
// SEULE définition du vivier : tous les lecteurs passent par ce module.

import { SLUG_OFFRE_FORMATEUR_FREELANCE } from "./formateur-freelance";

/** Slugs des offres réellement ouvertes (poste à pourvoir). Vide par défaut. */
export const SLUGS_OFFRES_OUVERTES: ReadonlySet<string> = new Set<string>([]);

export type StatutOffre = "independant" | "ouverte" | "vivier";

export type OffreAStatut = {
  readonly slug: string;
  readonly employmentType?: string | null;
  readonly secondaryEmploymentType?: string | null;
};

/** La phrase du vivier, identique partout. */
export const PHRASE_VIVIER = {
  fr: "Vivier de candidatures : pas de poste à pourvoir immédiatement. Nous vous contactons dès qu'un besoin s'ouvre.",
  en: "Talent pool: no position to fill right now. We will contact you as soon as a need opens.",
} as const;

/** Vrai seulement pour une offre explicitement ouverte. */
export function estOffreExplicitementOuverte(slug: string): boolean {
  return SLUGS_OFFRES_OUVERTES.has(slug);
}

/**
 * Le statut se lit dans le type de contrat et le slug, jamais dans un texte : un formateur en CDI
 * qui parle d'« indépendant » reste en vivier.
 */
export function statutOffre(o: OffreAStatut): StatutOffre {
  if (
    o.employmentType === "CONTRACTOR" ||
    o.secondaryEmploymentType === "CONTRACTOR" ||
    o.slug === SLUG_OFFRE_FORMATEUR_FREELANCE
  ) {
    return "independant";
  }
  return estOffreExplicitementOuverte(o.slug) ? "ouverte" : "vivier";
}

/** Vrai pour une offre en vivier. */
export function estOffreVivier(o: OffreAStatut): boolean {
  return statutOffre(o) === "vivier";
}

/** « 41 en vivier de candidatures, 12 ouverts aux freelances et indépendants » ; chaîne vide sans offre. */
export function ligneRepartition(offres: ReadonlyArray<OffreAStatut>): string {
  const n: Record<StatutOffre, number> = { independant: 0, ouverte: 0, vivier: 0 };
  for (const o of offres) n[statutOffre(o)] += 1;
  return [
    n.vivier > 0 ? `${n.vivier} en vivier de candidatures` : null,
    n.ouverte > 0 ? `${n.ouverte} à pourvoir` : null,
    n.independant > 0
      ? `${n.independant} ouvert${n.independant > 1 ? "s" : ""} aux freelances et indépendants`
      : null,
  ]
    .filter(Boolean)
    .join(", ");
}
