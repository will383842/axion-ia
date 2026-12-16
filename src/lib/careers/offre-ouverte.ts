// Offre « vivier » ou offre explicitement ouverte ? (décision de Will, 09/12/2026)
//
// Toute offre /carrieres publiée, non pourvue, non archivée, tier 1 et non expirée
// reste une ANNONCE pour Google (JSON-LD JobPosting), y compris une offre dite « vivier »
// ou à commission. Le statut vivier ne coupe donc PLUS le balisage : il ne change que
// le texte visible, qui dit « Recrutement permanent : nous recevons les candidatures en
// continu » (le balisage et le texte doivent concorder, règle Google for Jobs).
// La page vivier reste au plan du site des offres et reçoit URL_UPDATED à la publication.
//
/** Slugs des offres réellement ouvertes. Vide par défaut : tout est en recrutement permanent (texte « vivier »). */
export const SLUGS_OFFRES_OUVERTES: ReadonlySet<string> = new Set<string>([]);

/** Vrai seulement pour une offre explicitement ouverte. */
export function estOffreExplicitementOuverte(slug: string): boolean {
  return SLUGS_OFFRES_OUVERTES.has(slug);
}

/** Vrai pour une offre en vivier (le défaut). */
export function estOffreVivier(slug: string): boolean {
  return !estOffreExplicitementOuverte(slug);
}
