// Lecture des plans du site EN LIGNE, pour l'envoi quotidien aux moteurs.
import type { UrlSitemap } from "./indexnow-delta";

const AGENT = "axion-ia-indexnow-resubmit-bot/1.0";
const DELAI_MS = 30_000;

const balise = (bloc: string, nom: string): string | undefined =>
  bloc.match(new RegExp(`<${nom}>([^<]+)</${nom}>`))?.[1]?.trim();

/** `<loc>` et `<lastmod>` d'un plan. XML produit par notre code : une regex suffit. */
export function parseSitemap(xml: string): UrlSitemap[] {
  const urls: UrlSitemap[] = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const bloc = m[1] ?? "";
    const loc = balise(bloc, "loc");
    if (!loc) continue;
    const lastmod = balise(bloc, "lastmod");
    urls.push({ loc, ...(lastmod ? { lastmod } : {}) });
  }
  return urls;
}

export function parseSitemapIndex(xml: string): string[] {
  return [...xml.matchAll(/<sitemap>([\s\S]*?)<\/sitemap>/g)].flatMap(
    (m) => balise(m[1] ?? "", "loc") ?? [],
  );
}

async function lireTexte(url: string, etiquette: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": AGENT },
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (res.ok) return await res.text();
    console.warn(`[${etiquette}] fetch ${url} → ${res.status}`);
  } catch (err) {
    console.warn(`[${etiquette}] fetch ${url} error :`, err instanceof Error ? err.message : err);
  }
  return null;
}

/**
 * Réunit les plans pour Bing : la PREMIÈRE date lue d'une adresse gagne, dans l'ordre de l'index. Une
 * page figure aussi dans des plans d'images, sans date ou avec une autre : la dernière lue la rendrait
 * « sans date », donc jamais envoyée.
 */
export function premieresDates(plans: ReadonlyArray<ReadonlyArray<UrlSitemap>>): UrlSitemap[] {
  const vues = new Map<string, UrlSitemap>();
  for (const u of plans.flat()) if (u.lastmod && !vues.has(u.loc)) vues.set(u.loc, u);
  return [...vues.values()];
}

/**
 * Tous les plans de l'index. `complet` est faux dès qu'un seul n'a pas pu être lu, ou n'est pas un plan
 * (page d'attente ou de contrôle servie en 200).
 */
export async function lireTousLesPlans(
  siteUrl: string,
  etiquette: string,
): Promise<{ readonly plans: UrlSitemap[][]; readonly complet: boolean }> {
  const index = await lireTexte(`${siteUrl}/sitemap-index.xml`, etiquette);
  const subs = index ? parseSitemapIndex(index) : [];
  if (subs.length === 0) {
    console.warn(`[${etiquette}] sitemap-index illisible ou vide, abandon`);
    return { plans: [], complet: false };
  }
  const plans: UrlSitemap[][] = [];
  let lus = 0;
  for (const sub of subs) {
    const xml = await lireTexte(sub, etiquette);
    if (!xml) continue;
    plans.push(parseSitemap(xml));
    if (xml.includes("<urlset")) lus += 1;
  }
  return { plans, complet: lus === subs.length };
}
