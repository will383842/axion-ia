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

/** Même calcul que `dernierJourDuContrat` (resiliation.ts) : jour de Paris de l'effet moins un, à midi UTC. Pur. */
function dernierJourDuContratPur(effetLe: Date): Date {
  const j = effetLe.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const [a, m, d] = j.split("-").map(Number);
  return new Date(Date.UTC(a!, m! - 1, d! - 1, 12));
}

/** Le dernier jour du contrat : la veille de la prise d'effet (effet à 00 h de Paris). Pur. */
export function dernierJourCourtDepuisEffet(effetLe: Date): string {
  return jourCourtParis(dernierJourDuContratPur(effetLe));
}

/** Vrai seulement pour une résiliation 11.1 notifiée, pas encore prise d'effet, dont l'effet est à venir. */
export function estEnPreavis(
  r: { fondement: string; executeeAt: Date | null; effetLe: Date } | null | undefined,
  maintenant: Date = new Date(),
): boolean {
  return (
    !!r &&
    r.fondement === "11.1" &&
    r.executeeAt == null &&
    r.effetLe.getTime() > maintenant.getTime()
  );
}

/**
 * Console : dernier jour et prise d'effet à 0 h dites ensemble, pour qu'on ne les prenne pas pour deux dates
 * contradictoires. Sans dernier jour distinct (effet le jour même), rien à ajouter. Pur.
 */
export function precisionDernierJour(dernierJour: string | undefined, effetLe: string): string {
  if (!dernierJour || dernierJour === effetLe) return "";
  return `Dernier jour du contrat : le ${dernierJour} ; contrat terminé le ${effetLe} à 0 h.`;
}
