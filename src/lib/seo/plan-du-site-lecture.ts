// Lecture des plans du site EN LIGNE, pour les scripts de signalement (mise en ligne et quotidien).
import type { UrlSitemap } from "./indexnow-delta";

const AGENT = "axion-ia-indexnow-resubmit-bot/1.0";
const DELAI_MS = 30_000;

/** Plans qui portent les pages stratégiques (`indexnow-chemins.ts`). */
export const PLANS_STRATEGIQUES: ReadonlyArray<string> = [
  "/sitemap/pages.xml",
  "/sitemap/implantations.xml",
  "/sitemap-recrutement.xml",
];

const balise = (bloc: string, nom: string): string | undefined =>
  bloc.match(new RegExp(`<${nom}>([^<]+)</${nom}>`))?.[1]?.trim();

/** `<loc>`, `<lastmod>`, `<priority>` d'un plan. XML produit par notre code : une regex suffit. */
export function parseSitemap(xml: string): UrlSitemap[] {
  const urls: UrlSitemap[] = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const bloc = m[1] ?? "";
    const loc = balise(bloc, "loc");
    if (!loc) continue;
    const lastmod = balise(bloc, "lastmod");
    const priority = Number(balise(bloc, "priority") ?? Number.NaN);
    urls.push({
      loc,
      ...(lastmod ? { lastmod } : {}),
      ...(Number.isNaN(priority) ? {} : { priority }),
    });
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
 * Réunit plusieurs plans pour Bing : la PREMIÈRE date lue d'une adresse gagne, dans l'ordre de
 * l'index. Une page figure aussi dans des plans d'images, avec une autre date : la mise en ligne
 * (qui ne lit que `PLANS_STRATEGIQUES`) et le passage quotidien doivent retenir la même.
 */
export function premieresDates(plans: ReadonlyArray<ReadonlyArray<UrlSitemap>>): UrlSitemap[] {
  const vues = new Map<string, UrlSitemap>();
  for (const u of plans.flat()) if (u.lastmod && !vues.has(u.loc)) vues.set(u.loc, u);
  return [...vues.values()];
}

/** Tous les plans de l'index. `complet` est faux dès qu'un seul n'a pas pu être lu. */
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
  for (const sub of subs) {
    const xml = await lireTexte(sub, etiquette);
    if (xml) plans.push(parseSitemap(xml));
  }
  return { plans, complet: plans.length === subs.length };
}

/**
 * Les pages stratégiques présentes au plan, juste après une mise en ligne. Le paramètre `v` évite la
 * copie du CDN d'avant la mise en ligne (la purge tourne en parallèle).
 */
export async function lirePagesStrategiques(
  siteUrl: string,
  adresses: ReadonlyArray<string>,
  etiquette: string,
): Promise<UrlSitemap[]> {
  const textes = await Promise.all(
    PLANS_STRATEGIQUES.map((c) => lireTexte(`${siteUrl}${c}?v=${Date.now()}`, etiquette)),
  );
  const voulues = new Set(adresses);
  return premieresDates(textes.map((t) => (t ? parseSitemap(t) : []))).filter((u) =>
    voulues.has(u.loc),
  );
}
