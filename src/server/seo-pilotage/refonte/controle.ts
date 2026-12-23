/**
 * SEO-REFONTE-1 : contrôle SEO d'une page passée en version 2027, à partir de son HTML rendu et de sa
 * présence au plan du site. PUR (aucun réseau, base ni variable d'environnement).
 */
export type DefautRefonte =
  | "titre"
  | "description"
  | "canonique"
  | "noindex"
  | "jsonld_absent"
  | "jsonld_illisible"
  | "fil_ariane"
  | "h1"
  | "hors_plan"
  | "sans_lastmod";

export function controlerPage(
  url: string,
  html: string,
  plan: { present: boolean; lastmod: string | null },
): DefautRefonte[] {
  const out: DefautRefonte[] = [];
  const sansBarre = (u: string) => u.replace(/\/$/, "");
  if (!/<title[^>]*>[^<]+<\/title>/i.test(html)) out.push("titre");
  if (!/<meta[^>]+name=["']description["'][^>]+content=["'][^"']/i.test(html))
    out.push("description");
  const href = /<link[^>]+rel=["']canonical["'][^>]*>/i
    .exec(html)?.[0]
    .match(/href=["']([^"']+)["']/i)?.[1];
  if (!href || sansBarre(href) !== sansBarre(url)) out.push("canonique");
  if (/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html)) out.push("noindex");

  const blocs = [
    ...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi),
  ].map((m) => m[1] ?? "");
  let illisible = false;
  for (const b of blocs) {
    try {
      JSON.parse(b);
    } catch {
      illisible = true;
    }
  }
  if (blocs.length === 0) out.push("jsonld_absent");
  if (illisible) out.push("jsonld_illisible");
  const accueil = /\/fr$/.test(sansBarre(url));
  if (!accueil && !blocs.some((b) => b.includes('"BreadcrumbList"'))) out.push("fil_ariane");

  const sansScripts = html.replace(/<(script|template)\b[\s\S]*?<\/\1>/gi, "");
  if ((sansScripts.match(/<h1\b/gi) ?? []).length !== 1) out.push("h1");
  if (!plan.present) out.push("hors_plan");
  else if (!plan.lastmod) out.push("sans_lastmod");
  return out;
}
