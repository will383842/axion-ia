/**
 * Date de fin AFFICHÉE d'une offre d'emploi : la balise `validThrough` et la mention « candidatures
 * jusqu'au … » de la page la lisent ici, par la même fonction.
 *
 * Décision du propriétaire du site (31/12/2026, elle remplace celle du 03/07/2026 « pas de date
 * automatique ») : sans date saisie dans la console, la date est le 31 décembre de l'année SUIVANTE,
 * 23 h 59 min 59 s, heure de Paris. Elle avance donc seule chaque année, et une offre ne se ferme
 * jamais seule.
 *
 * 🔑 C'est un AFFICHAGE. Cette date n'est jamais écrite en base ni lue par `isOfferClosed`, le plan du
 * site, l'indexation ou la console : seule une date SAISIE (`JobOffer.validThrough`) clôt une offre.
 */

/** Le 31 décembre est toujours en heure d'hiver à Paris : UTC+1. */
const DECALAGE_PARIS_31_DECEMBRE = "+01:00";

/** Année civile de `maintenant`, lue à Paris (le 31/12 à 23 h 30 à Paris est encore l'année en cours). */
function anneeAParis(maintenant: Date): number {
  const annee = new Intl.DateTimeFormat("en-CA", { year: "numeric", timeZone: "Europe/Paris" })
    .formatToParts(maintenant)
    .find((p) => p.type === "year")?.value;
  return Number(annee);
}

/** 31 décembre de l'année suivante, 23:59:59 heure de Paris, au format ISO 8601 avec décalage. */
export function finAutomatiqueIso(maintenant: Date): string {
  return `${anneeAParis(maintenant) + 1}-12-31T23:59:59${DECALAGE_PARIS_31_DECEMBRE}`;
}

/** Date saisie dans la console, sinon la date automatique ci-dessus. L'horloge est un paramètre. */
export function dateFinAffichee(saisie: Date | null | undefined, maintenant: Date): Date {
  return saisie ?? new Date(finAutomatiqueIso(maintenant));
}

/** Même date, au format de la balise : la saisie en `toISOString()` (inchangé), sinon l'automatique. */
export function dateFinAfficheeIso(saisie: Date | null | undefined, maintenant: Date): string {
  return saisie ? saisie.toISOString() : finAutomatiqueIso(maintenant);
}
