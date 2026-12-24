/** Codes de `ingestion/jour.ts` (colonne « Erreur » des chargements). Inconnu : montré tel quel. */
const ERREURS_IMPORT: Readonly<Record<string, string>> = {
  quota: "quota de Google atteint",
  refus: "accès refusé par Google",
  identifiants_absents: "identifiants Google absents",
  // Réponse d'erreur, mais aussi réseau coupé ou jeton refusé : on ne dit pas que Google a répondu.
  erreur: "échec de l'appel à Google",
  incomplet: "réponse de Google incomplète",
  exception: "panne pendant le chargement",
  tables_absentes: "base pas encore à jour",
  jour_invalide: "date demandée invalide",
};

export const libelleErreurImport = (code: string | null): string =>
  code === null ? "—" : (ERREURS_IMPORT[code] ?? code);
