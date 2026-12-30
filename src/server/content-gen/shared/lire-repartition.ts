/** Saisie d'une répartition en JSON (profils de distribution) : un objet de poids positifs. */
export function lireRepartition(
  brut: unknown,
): { ok: true; valeur: Record<string, number> } | { ok: false; message: string } {
  const refus = {
    ok: false as const,
    message: 'Saisie illisible : attendu une liste de poids, par exemple {"blog_article": 100}.',
  };
  let lu: unknown;
  try {
    lu = JSON.parse(String(brut ?? ""));
  } catch {
    return refus;
  }
  if (lu === null || typeof lu !== "object" || Array.isArray(lu)) return refus;
  const poids = Object.values(lu as Record<string, unknown>);
  if (!poids.every((v) => typeof v === "number" && v >= 0)) return refus;
  return { ok: true, valeur: lu as Record<string, number> };
}
