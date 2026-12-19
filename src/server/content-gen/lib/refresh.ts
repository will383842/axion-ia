/**
 * Régénération en place (« refresh ») : un job est un refresh quand son `inputPayload` porte
 * `refreshArticleId`. Module pur, sans import, partagé par le worker de génération et ses gardes.
 */
export function refreshArticleIdDe(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const v = (payload as Record<string, unknown>)["refreshArticleId"];
  return typeof v === "string" && v.length > 0 ? v : null;
}

/** Ce qu'un refresh doit écarter de ses comparaisons : l'article remplacé et le job qui l'a produit. */
export interface ExclusionRefresh {
  readonly articleId: string;
  readonly sourceJobId: string | null;
}

/** `null` hors refresh : les contrôles restent alors strictement inchangés. */
export function exclusionRefreshDe(
  payload: unknown,
  sourceJobId: string | null | undefined,
): ExclusionRefresh | null {
  const articleId = refreshArticleIdDe(payload);
  return articleId ? { articleId, sourceJobId: sourceJobId ?? null } : null;
}

/**
 * Conditions Prisma `NOT` à ajouter à un corpus d'articles publiés (vide hors refresh) :
 * l'article remplacé, et tout article issu du job source.
 */
export function conditionsHorsRefresh(
  ex: ExclusionRefresh | null | undefined,
): Array<{ id: string } | { generatedByJobId: string }> {
  if (!ex) return [];
  const c: Array<{ id: string } | { generatedByJobId: string }> = [{ id: ex.articleId }];
  if (ex.sourceJobId) c.push({ generatedByJobId: ex.sourceJobId });
  return c;
}
