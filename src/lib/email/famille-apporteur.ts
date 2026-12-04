/**
 * « Cet e-mail est-il adressé à un APPORTEUR (ou à un candidat apporteur) ? »
 *
 * Module PUR : aucune dépendance serveur. Il décide, à UN seul endroit, quels gabarits portent
 * l'habillage commun de la famille apporteur (`renderEmailTemplate` → `EmailLayout`) :
 *
 *   - une seule salutation : « Bonjour Prénom, » SEULE sur sa ligne, jamais collée à la phrase ;
 *   - une seule signature : Williams Jullin, nom et rôle (bloc court), quelle que soit la famille
 *     d'e-mail du gabarit ;
 *   - sous chaque bouton à lien personnel : « Ce lien vous est personnel : ne le transférez pas. ».
 *
 * Un gabarit qui rejoint la famille s'ajoute ICI (préfixe ou nom) : `les-emails-apporteur-*.spec.ts`
 * parcourt le registre et rougit pour un gabarit `apporteur-*` qui sortirait de la règle sans le dire.
 */

/** Alertes INTERNES : adressées à l'équipe, jamais à un apporteur. Hors habillage. */
const INTERNES: ReadonlySet<string> = new Set([
  "apporteur-declaration-recue",
  "apporteur-dossier-a-verifier",
  "candidature-commercial-recap",
]);

/** Noms hors préfixe qui appartiennent à la famille. */
const NOMS: ReadonlySet<string> = new Set<string>([]);

const PREFIXES = ["apporteur-", "lead-apporteur-", "candidature-commercial-"] as const;

/** Vrai pour un gabarit de la famille apporteur (les alertes internes sont exclues). */
export function estGabaritFamilleApporteur(name: string): boolean {
  if (INTERNES.has(name)) return false;
  if (NOMS.has(name)) return true;
  return PREFIXES.some((p) => name.startsWith(p));
}

/**
 * Vrai pour un rendu qui prend l'habillage apporteur : un gabarit de la famille, ou une réponse
 * écrite à la main (`submission-reply`) ou l'accusé de candidature (`candidature-recue`, envoyé à
 * toutes les offres, formateurs compris) adressés à un candidat apporteur (`payload.apporteur`).
 */
export function habillageApporteur(name: string, payload: Record<string, unknown>): boolean {
  // Gabarits partagés avec d'autres publics : l'habillage n'est posé que par une charge EXPLICITE
  // (`apporteur: true`) de l'appelant. Sans elle (job ancien, candidature non apporteur) : rendu d'avant.
  if (name === "submission-reply" || name === "candidature-recue")
    return payload["apporteur"] === true;
  return estGabaritFamilleApporteur(name);
}
