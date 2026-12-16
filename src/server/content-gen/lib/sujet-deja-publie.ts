import { slugify } from "@/lib/slug";

/**
 * Contrôle du slug AVANT de dépenser (2026-12-16).
 *
 * Constat : de nombreux jobs échouaient en définitif avec `duplicate_slug` APRÈS la
 * génération, la relecture et le paiement de l'article, parce que le slug était déjà pris
 * (cf. `new-article-slug.ts` : on refuse les doublons, on ne suffixe jamais -2, -3). Le
 * refus est juste, mais il arrivait trop tard.
 *
 * Ici on regarde, avant l'appel IA, si le sujet du job (titre, sinon mot-clé principal)
 * correspond à un slug déjà en ligne ou déjà redirigé. Si oui, le job est annulé sans
 * rien dépenser. Le contrôle de publication reste le filet pour le slug final choisi par
 * le générateur.
 */
export async function slugSujetDejaPris(
  payload: Record<string, unknown>,
  motCle: string | undefined,
  slugPris: (slug: string) => Promise<boolean>,
): Promise<string | null> {
  // Régénération en place : le slug existant est précisément celui qu'on conserve.
  const refresh = payload["refreshArticleId"];
  if (typeof refresh === "string" && refresh.length > 0) return null;

  const sources = [payload["title"], payload["rssTitle"], motCle];
  const candidats: string[] = [];
  for (const s of sources) {
    if (typeof s !== "string" || !s.trim()) continue;
    const slug = slugify(s);
    if (slug && !candidats.includes(slug)) candidats.push(slug);
  }
  for (const slug of candidats) {
    if (await slugPris(slug)) return slug;
  }
  return null;
}
