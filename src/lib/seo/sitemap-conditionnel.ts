/**
 * P-technique-9 — lecture conditionnelle des plans du site (sitemaps).
 *
 * Les routes passent ici leur corps XML FINAL : l'ETag est l'empreinte de ce corps (il change dès
 * qu'une URL ou un `lastmod` change) et `Last-Modified` est le plus récent `<lastmod>` du plan,
 * jamais l'heure de génération. Si la requête porte `If-None-Match` et que le plan n'a pas
 * changé : 304 sans corps. `If-Modified-Since` n'est pas honoré (les `lastmod` de repli
 * éditoriaux ne prouvent pas que le corps est inchangé).
 *
 * Les réponses 503 (`reponseSitemap503`) et 404 ne passent PAS par ici.
 */
import { reponseConditionnelle } from "@/lib/http/lecture-conditionnelle";

/** Plus récent `<lastmod>` lisible du plan, ou `undefined` si aucun. */
export function dernierLastmod(xml: string): Date | undefined {
  let max: number | undefined;
  for (const m of xml.matchAll(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/g)) {
    const t = Date.parse(m[1] ?? "");
    if (Number.isFinite(t) && (max === undefined || t > max)) max = t;
  }
  return max === undefined ? undefined : new Date(max);
}

export function reponseSitemapConditionnelle(
  req: Pick<Request, "method" | "headers"> | undefined,
  xml: string,
  headers: Readonly<Record<string, string>>,
): Response {
  const requete = req ?? { method: "GET", headers: new Headers() };
  const modifieeLe = dernierLastmod(xml);
  return reponseConditionnelle(requete, xml, {
    headers,
    ...(modifieeLe ? { modifieeLe } : {}),
  });
}
