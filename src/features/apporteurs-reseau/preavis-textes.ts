// IMP-24 : textes et calculs PURS du préavis (aucun accès base, importable partout).

export const LIBELLE_EN_PREAVIS = "En préavis";

/** Durée du préavis affichée (article 11.1). */
export const PREAVIS_JOURS_AFFICHE = 30;

/** JJ/MM/AAAA, heure de Paris. */
export function jourCourtParis(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** « Fin du contrat : le 31/12/2026 (préavis de 30 jours). » ; sans parenthèse hors 11.1. */
export function phraseFinDeContrat(dernierJourCourt: string, preavis: boolean): string {
  return `Fin du contrat : le ${dernierJourCourt}${preavis ? ` (préavis de ${PREAVIS_JOURS_AFFICHE} jours)` : ""}.`;
}

export const PHRASE_ESPACE_OUVERT = "L'espace reste ouvert jusqu'à cette date.";

/** Le dernier jour du contrat : la veille de la prise d'effet (effet à 00 h de Paris). Pur. */
export function dernierJourCourtDepuisEffet(effetLe: Date): string {
  return jourCourtParis(new Date(effetLe.getTime() - 60_000));
}
