/**
 * Cause d'une tâche échouée, en une phrase simple (défaut 531). Module PUR.
 *
 * L'erreur gardée par la file peut porter une adresse interne, une requête ou un secret : elle est
 * rangée ici dans une LISTE FERMÉE de codes, et seul le code sort. Une erreur inconnue reste
 * « non reconnue » : jamais de texte brut à l'écran, jamais de cause devinée.
 */
export const PHRASES_CAUSE = {
  interrompue:
    "elle a été coupée plusieurs fois avant la fin (par exemple par des mises en ligne rapprochées)",
  base: "la base de données ne répondait pas",
  base_refus: "la base de données a refusé une lecture ou une écriture",
  memoire: "la mémoire de travail du serveur (Redis) ne répondait pas",
  quota: "le quota du service interrogé était atteint",
  delai: "une réponse attendue n'est pas arrivée à temps",
  reseau: "une connexion du serveur a été coupée",
  inconnue: "cause non reconnue, à lire dans le journal du serveur",
  absente: "aucune cause n'a été enregistrée",
} as const;
export type CodeCause = keyof typeof PHRASES_CAUSE;

/** Ordre voulu : du plus précis au plus général (un message Prisma cite parfois un réseau coupé). */
const REGLES: ReadonlyArray<readonly [CodeCause, RegExp]> = [
  ["interrompue", /job (?:started|stalled) more than allowable limit/i],
  [
    "base",
    /can't reach database server|timed out fetching a new connection|server has closed the connection|too many (?:database )?(?:clients|connections)|unable to start a transaction|transaction already closed|\bP(?:1001|1002|1008|1017|2024|2028)\b/i,
  ],
  ["base_refus", /invalid `?[\w.$]*prisma|\bprisma\b[\s\S]*\binvocation\b|\bP2\d{3}\b/i],
  ["memoire", /max retries per request|connection is closed|\bredis\b|command not allowed when/i],
  ["quota", /\bquota\b|rate limit|too many requests|\b429\b/i],
  ["delai", /timed? ?out|aborted|\bETIMEDOUT\b/i],
  ["reseau", /\b(?:ECONNREFUSED|ECONNRESET|ENOTFOUND|EPIPE|EAI_AGAIN)\b|fetch failed|socket/i],
];

export function codeCauseEchec(brut: string | null | undefined): CodeCause {
  const texte = (brut ?? "").trim().slice(0, 4_000);
  if (texte === "") return "absente";
  return REGLES.find(([, re]) => re.test(texte))?.[0] ?? "inconnue";
}

/** Phrase d’un code ; tout autre motif = « aucune cause enregistrée ». */
export function phraseCause(code: string | null): string {
  return code !== null && Object.hasOwn(PHRASES_CAUSE, code)
    ? PHRASES_CAUSE[code as CodeCause]
    : PHRASES_CAUSE.absente;
}
