/**
 * Contrôle SEO AVANT publication, bloquant et indépendant de tout drapeau (audit SEO/GEO § 6,
 * contrôles 1, 2, 5, 6 ; défaut P5). Fonction PURE : elle juge les métas finales et le corps, ne
 * corrige rien. Les contrôles plus fins (réponse directe, sources, maillage) restent dans la porte
 * qualité ; ceux-ci sont les minima qu'aucune page ne doit franchir en défaut.
 */

export const META_TITRE_MIN = 30;
export const META_TITRE_MAX = 60;
export const META_DESCRIPTION_MIN = 120;
export const META_DESCRIPTION_MAX = 160;
export const H2_MIN = 3;
export const H2_MAX = 8;

export type CodeSeoAvantPublication =
  | "meta-titre-longueur"
  | "meta-titre-marque"
  | "meta-titre-mot-cle"
  | "meta-description-longueur"
  | "h1-dans-le-corps"
  | "residu-markdown"
  | "h2-hors-bornes";

export interface EcartSeoAvantPublication {
  readonly code: CodeSeoAvantPublication;
  readonly detail: string;
}

export interface EntreeSeoAvantPublication {
  readonly contentType: string;
  readonly metaTitle: string;
  readonly metaDescription: string;
  readonly bodyHtml: string;
  readonly motCle: string | null;
}

const norme = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const TITRES_HORS_COMPTE = /^(sources?|faq|questions? fr[ée]quentes|foire aux questions)\b/i;

/** Vrai si le mot-clé (ou tous ses mots de 4 lettres et plus) figure dans le titre. */
export function titreContientMotCle(titre: string, motCle: string): boolean {
  const t = norme(titre);
  const k = norme(motCle).trim();
  if (k === "" || t.includes(k)) return true;
  const mots = k.split(/[^a-z0-9]+/).filter((m) => m.length >= 4);
  return mots.length > 0 && mots.every((m) => t.includes(m.slice(0, Math.max(4, m.length - 2))));
}

export function controlerSeoAvantPublication(
  e: EntreeSeoAvantPublication,
): ReadonlyArray<EcartSeoAvantPublication> {
  const ecarts: EcartSeoAvantPublication[] = [];
  const mt = e.metaTitle.trim();
  if (mt.length < META_TITRE_MIN || mt.length > META_TITRE_MAX)
    ecarts.push({
      code: "meta-titre-longueur",
      detail: `metaTitle de ${mt.length} caractères (${META_TITRE_MIN}-${META_TITRE_MAX})`,
    });
  if (/axion-ia/i.test(mt))
    ecarts.push({
      code: "meta-titre-marque",
      detail: "la marque est ajoutée par le gabarit, pas par le metaTitle",
    });
  if (e.motCle && mt !== "" && !titreContientMotCle(mt, e.motCle))
    ecarts.push({
      code: "meta-titre-mot-cle",
      detail: `metaTitle sans le mot-clé « ${e.motCle} »`,
    });

  const md = e.metaDescription.trim();
  if (md.length < META_DESCRIPTION_MIN || md.length > META_DESCRIPTION_MAX)
    ecarts.push({
      code: "meta-description-longueur",
      detail: `méta-description de ${md.length} caractères (${META_DESCRIPTION_MIN}-${META_DESCRIPTION_MAX})`,
    });

  if (/<h1\b/i.test(e.bodyHtml))
    ecarts.push({ code: "h1-dans-le-corps", detail: "un H1 reste dans le corps" });
  const brut = e.bodyHtml.replace(/<[^>]+>/g, "\n");
  if (/^\s*#{1,6}\s+\S/m.test(brut) || /\*\*[^*\n]+\*\*/.test(brut))
    ecarts.push({
      code: "residu-markdown",
      detail: "résidu Markdown (« # » ou « ** ») dans le corps",
    });

  // Une actualité reprise d'un flux peut être courte : le décompte des H2 ne vise que le blog.
  if (e.contentType !== "blog_from_rss") {
    const h2 = [...e.bodyHtml.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)]
      .map((m) => m[1]!.replace(/<[^>]+>/g, "").trim())
      .filter((t) => t !== "" && !TITRES_HORS_COMPTE.test(t));
    if (h2.length < H2_MIN || h2.length > H2_MAX)
      ecarts.push({
        code: "h2-hors-bornes",
        detail: `${h2.length} H2 (${H2_MIN}-${H2_MAX} hors Sources et FAQ)`,
      });
  }
  return ecarts;
}
