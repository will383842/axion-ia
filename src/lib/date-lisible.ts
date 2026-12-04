/**
 * Date affichée au lecteur : « 16 août 2026 » depuis « 2026-08-16 » (ou un horodatage ISO complet).
 * Fuseau UTC sur le jour ISO : aucun décalage d'un jour, quel que soit le fuseau du serveur.
 * Une valeur qui ne commence pas par un jour ISO (texte déjà formaté) est rendue telle quelle.
 * L'attribut `dateTime` des balises `<time>` garde, lui, la valeur ISO.
 */
export function dateLisible(valeur: string, locale: string): string {
  const jour = /^\d{4}-\d{2}-\d{2}(?=$|T)/.exec(valeur)?.[0];
  if (!jour) return valeur;
  const date = new Date(`${jour}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return valeur;
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
