/**
 * Régénération en place (« refresh ») : un job est un refresh quand son `inputPayload` porte
 * `refreshArticleId`. Module pur, sans import, partagé par le worker de génération et ses gardes.
 */
export function refreshArticleIdDe(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const v = (payload as Record<string, unknown>)["refreshArticleId"];
  return typeof v === "string" && v.length > 0 ? v : null;
}
