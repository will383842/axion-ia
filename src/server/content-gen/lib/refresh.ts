/**
 * Régénération en place (« refresh ») : un job est un refresh quand son `inputPayload` porte
 * `refreshArticleId`. Module pur, sans import, partagé par le worker de génération et ses gardes.
 */
export function refreshArticleIdDe(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const v = (payload as Record<string, unknown>)["refreshArticleId"];
  return typeof v === "string" && v.length > 0 ? v : null;
}

/**
 * Ce qu'un refresh doit écarter de ses comparaisons : l'article remplacé, et lui seul.
 * (Exclure aussi « tout article du job source » ferait, en SQL, écarter les lignes dont
 * `generatedByJobId` est NULL : `NOT (x = y)` vaut NULL, donc faux.)
 */
export interface ExclusionRefresh {
  readonly articleId: string;
}

/** `null` hors refresh : les contrôles restent alors strictement inchangés. */
export function exclusionRefreshDe(payload: unknown): ExclusionRefresh | null {
  const articleId = refreshArticleIdDe(payload);
  return articleId ? { articleId } : null;
}

/** Conditions Prisma `NOT` à ajouter à un corpus d'articles publiés (vide hors refresh). */
export function conditionsHorsRefresh(
  ex: ExclusionRefresh | null | undefined,
): Array<{ id: string }> {
  return ex ? [{ id: ex.articleId }] : [];
}
