/**
 * Test réel d'un lien interne pour B13 (lot L3) : HEAD puis GET bornés, 3 redirections au plus,
 * même hôte, 200 attendu. `fetch` est injecté (aucun réseau ici). Toute erreur rend « mort ».
 * « non_indexable » : `X-Robots-Tag` ou balise meta robots contenant `noindex`.
 */

import type { EtatLien } from "./types";

export const DELAI_TEST_LIEN_MS = 5000;
export const REDIRECTIONS_MAX = 3;

export type FetchLien = (
  url: string,
  init: { method: "HEAD" | "GET"; redirect: "manual"; signal: AbortSignal },
) => Promise<{
  status: number;
  headers: { get(nom: string): string | null };
  text?: () => Promise<string>;
}>;

const NOINDEX = /noindex/i;
const META_ROBOTS = /<meta\b[^>]*name\s*=\s*["']robots["'][^>]*>/gi;

async function suivre(
  urlDepart: string,
  methode: "HEAD" | "GET",
  fetchFn: FetchLien,
): Promise<EtatLien> {
  const hote = new URL(urlDepart).hostname;
  let url = urlDepart;
  for (let i = 0; i <= REDIRECTIONS_MAX; i++) {
    const r = await fetchFn(url, {
      method: methode,
      redirect: "manual",
      signal: AbortSignal.timeout(DELAI_TEST_LIEN_MS),
    });
    if (r.status >= 300 && r.status < 400) {
      const loc = r.headers.get("location");
      if (!loc) return "mort";
      const suite = new URL(loc, url);
      if (suite.hostname !== hote) return "mort";
      url = suite.toString();
      continue;
    }
    if (r.status !== 200) return "mort";
    if (NOINDEX.test(r.headers.get("x-robots-tag") ?? "")) return "non_indexable";
    if (methode === "GET" && r.text) {
      const html = (await r.text()).slice(0, 1_000_000);
      for (const m of html.matchAll(META_ROBOTS)) if (NOINDEX.test(m[0])) return "non_indexable";
    }
    return "sain";
  }
  return "mort"; // trop de redirections
}

/** `sain` seulement si un GET final rend 200 sans noindex ; le HEAD sert à écarter vite les morts. */
export async function testerLienSite(
  urlSite: string,
  chemin: string,
  fetchFn: FetchLien,
): Promise<EtatLien> {
  try {
    const url = new URL(chemin, urlSite).toString();
    if (new URL(url).hostname !== new URL(urlSite).hostname) return "mort";
    const tete = await suivre(url, "HEAD", fetchFn).catch(() => "mort" as EtatLien);
    if (tete === "non_indexable") return "non_indexable";
    // HEAD refusé (405) ou en erreur : le GET tranche ; HEAD sain : le GET confirme (meta robots).
    return await suivre(url, "GET", fetchFn);
  } catch {
    return "mort";
  }
}
