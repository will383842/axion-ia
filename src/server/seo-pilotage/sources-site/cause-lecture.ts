/**
 * Pourquoi une lecture d'audience a échoué : code FERMÉ (jamais la clé, l'adresse ni le corps de la
 * réponse) et la phrase correspondante. Module PUR.
 */
export function codeEchecLecture(err: unknown): string {
  const e = err as { name?: unknown; message?: unknown } | null;
  const http = /^http_(\d{3})$/.exec(String(e?.message ?? ""));
  if (http) return `http_${http[1]}`;
  if (e?.name === "TimeoutError" || e?.name === "AbortError") return "delai";
  if (e?.name === "SyntaxError") return "reponse_illisible";
  return "reseau";
}

export function phraseEchecLecture(code: string | undefined): string | null {
  if (!code) return null;
  if (code === "delai") return "Aucune réponse dans le délai.";
  if (code === "reseau") return "La connexion n'a pas abouti.";
  if (code === "reponse_illisible") return "La réponse reçue n'est pas lisible.";
  const statut = /^http_(\d{3})$/.exec(code)?.[1];
  if (!statut) return null;
  if (statut === "401" || statut === "403") return `La clé de lecture est refusée (${statut}).`;
  if (statut === "404") return "L'adresse de lecture n'existe pas sur ce serveur (404).";
  if (statut === "400") return "La demande est refusée (400 : mesure, dimension ou objectif).";
  if (statut.startsWith("5")) return `Le serveur de mesure a répondu en erreur (${statut}).`;
  return `Le serveur de mesure a refusé la lecture (${statut}).`;
}
