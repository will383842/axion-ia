/**
 * Les textes de marque des visuels (MESSAGES-MARQUE § 3.0 et § 4, validés par Will le 09/12/2026). Trois étages :
 * QUI (prénom + mention), CE QUE LE DIRIGEANT GAGNE (l'accroche : une tâche nommée), POURQUOI C'EST SÉRIEUX (le
 * socle : société, offre, réseau national). « peut vous rendre » : jamais une promesse de résultat (contrat).
 */
export const FIN_ACCROCHE = "l’IA peut vous rendre du temps.";

/** L'accroche générale, repli de toutes les variantes par secteur. */
export const ACCROCHE = `Devis, relances, factures : ${FIN_ACCROCHE}`;

/** Accroche par secteur : (motif sur le nom du secteur de la page) → trois tâches du métier. */
const TACHES_PAR_SECTEUR: readonly (readonly [RegExp, string])[] = [
  [/btp|b[âa]timent|second [œo]uvre/i, "Devis, situations, relances"],
  [/artisan/i, "Devis, factures, plannings"],
  [/\b(tpe|pme|eti)\b|organisation/i, "Du bureau à l’atelier"],
  [/sant[ée]|m[ée]dic|cabinet/i, "Rendez-vous, courriers, comptes rendus"],
  [/droit|avocat|notaire/i, "Recherches, actes, comptes rendus"],
  [/comptab|expertise/i, "Pièces, saisies, relances"],
  [/immobili/i, "Annonces, visites, dossiers"],
  [/h[ôo]tel|restaura/i, "Réservations, avis, plannings"],
  [/industri/i, "Procédures, plannings, comptes rendus"],
  [/transport|logisti/i, "Tournées, bons, réclamations"],
  [/agricult|viticult/i, "Déclarations, commandes, plannings"],
];

/** L'accroche de la personne : celle de son PREMIER secteur déclaré, sinon l'accroche générale. */
export function accrocheDe(secteurs: readonly string[]): string {
  const premier = secteurs[0];
  if (!premier) return ACCROCHE;
  const taches = TACHES_PAR_SECTEUR.find(([motif]) => motif.test(premier))?.[1];
  return taches ? `${taches} : ${FIN_ACCROCHE}` : ACCROCHE;
}

/** Le socle de marque (étage 3), en rubans : une société, son offre, un réseau national. */
export const SOCLE_MARQUE = [
  "Entreprise française",
  "Formation et intégration de l’IA",
  "Partout en France",
  "Axion-IA.com",
] as const;

/** Version courte, quand la place manque. */
export const SOCLE_COURT = "Entreprise française · Partout en France";

/** Les offres, sur les visuels à un seul ruban (LinkedIn, TikTok). */
export const SERVICES_MARQUE = ["Journée IA", "Formation", "Intégration"] as const;
export const OFFRE_MARQUE = [
  "Entreprise française",
  ...SERVICES_MARQUE,
  "Partout en France",
] as const;
