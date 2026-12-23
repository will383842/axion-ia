/**
 * P-sitemap-5 — découpage d'un plan trop plein en plusieurs fichiers à CHEMINS distincts (jamais `?page=`).
 * La page 1 garde son adresse ; les suivantes sont `/sitemaps/<plan>/2.xml`, `3.xml`…
 *
 * Interrupteur `SEO_PLANS_DECOUPAGE_ENABLED` (site), éteint par défaut : sans lui, comportement inchangé.
 * Module pur, sans import.
 */
export const URLS_PAR_PAGE = 1000;

export function decoupageActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_PLANS_DECOUPAGE_ENABLED"] === "true";
}

/** Nombre de pages d'un plan ; toujours au moins la page 1. */
export function nombreDePages(lignes: number): number {
  return Math.max(1, Math.ceil(lignes / URLS_PAR_PAGE));
}

/** `2.xml` → 2. La page 1 n'existe pas sous ce chemin ; toute autre forme → `null`. */
export function numeroDePage(fichier: string): number | null {
  const m = /^([1-9]\d{0,3})\.xml$/.exec(fichier);
  const n = m ? Number(m[1]) : 0;
  return n >= 2 ? n : null;
}

/** Chemins des pages 2 et suivantes d'un plan, pour l'index. */
export function cheminsDesPagesSuivantes(plan: string, pages: number): string[] {
  return Array.from({ length: Math.max(0, pages - 1) }, (_, i) => `/sitemaps/${plan}/${i + 2}.xml`);
}
