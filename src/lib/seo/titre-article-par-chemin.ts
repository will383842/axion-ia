/**
 * Titre propre à un article, lu CÔTÉ SERVEUR dans la source de contenu à partir du chemin de la page
 * (`/<rubrique>/<slug>`). Jamais lu dans l'URL : l'URL de la carte ne porte que le chemin, donc
 * personne ne peut faire écrire un texte libre sous le logo. Module serveur (accès base de données).
 *
 * Sert la route `/api/og/carte/page/<chemin>` : chaque article a sa carte, au lieu de la carte
 * commune de sa rubrique (règle du propriétaire : pas de doublons, chaque page a son image).
 */
import { getCaseStudy } from "@/content/case-studies";
import { fetchPublicKbBySlug } from "@/lib/knowledge/public-fetch";
import { getHelpArticleBySlug } from "@/lib/help-articles/reader";
import { compterMots, MOTS_TITRE_MAX } from "@/lib/images/regles";
import { getPressReleaseBySlug } from "@/server/press/queries";
import { loadBlogArticleForView } from "@/server/content-gen/blog/loader";
import { loadGuideForView } from "@/server/content-gen/guides/loader";

/** Rubriques dont les pages `/<rubrique>/<slug>` sont des articles à carte propre. */
export const RUBRIQUES_ARTICLES = [
  "connaissances",
  "presse",
  "cas-concrets",
  "centre-aide",
  "guides",
  "blog",
  "actualites",
] as const;

type RubriqueArticle = (typeof RUBRIQUES_ARTICLES)[number];

const LECTEURS: Record<RubriqueArticle, (slug: string) => Promise<string | undefined>> = {
  connaissances: async (s) => (await fetchPublicKbBySlug(s))?.title,
  presse: async (s) => (await getPressReleaseBySlug("fr", s))?.title,
  "cas-concrets": async (s) => getCaseStudy(s)?.fr.title,
  "centre-aide": async (s) => (await getHelpArticleBySlug(s, "fr"))?.fr.title,
  guides: async (s) => (await loadGuideForView(s, "fr"))?.title,
  blog: async (s) => (await loadBlogArticleForView(s, "fr"))?.title,
  // Les actualités sont des articles de la même table : même lecteur.
  actualites: async (s) => (await loadBlogArticleForView(s, "fr"))?.title,
};

const MOTS_LIAISON = new Set([
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "l'",
  "d'",
  "et",
  "ou",
  "à",
  "au",
  "aux",
  "en",
  "un",
  "une",
  "pour",
  "sur",
  "par",
  "dans",
]);

/** Titre borné aux limites de la charte : 8 mots et 80 signes au plus, sans mot de liaison final. */
export function titreDeCarteArticle(brut: string): string {
  const mots = brut.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  let gardes = mots.slice(0, MOTS_TITRE_MAX);
  if (gardes.length < mots.length) {
    while (gardes.length > 3 && MOTS_LIAISON.has(gardes[gardes.length - 1]!.toLowerCase())) {
      gardes = gardes.slice(0, -1);
    }
  }
  let titre = gardes.join(" ").replace(/[,;:\-–—]+$/u, "");
  while (titre.length > 80 && titre.includes(" ")) titre = titre.slice(0, titre.lastIndexOf(" "));
  return compterMots(titre) > MOTS_TITRE_MAX ? "" : titre.slice(0, 80);
}

/** Mot d'accent : le plus long mot du titre qui finit par une lettre (le schéma exige un mot entier du titre). */
export function accentDeCarteArticle(titre: string): string | undefined {
  let choisi: string | undefined;
  for (const mot of titre.split(/\s+/)) {
    if (!/\p{L}$/u.test(mot)) continue;
    const fin = mot.split(/['’]/).pop() ?? mot;
    if (fin.length > (choisi?.length ?? 0)) choisi = fin;
  }
  return choisi;
}

export interface TitreArticle {
  /** Vrai si la page est un article (`/<rubrique>/<slug>`), même si son titre n'a pas été trouvé. */
  article: boolean;
  titre?: string;
  accent?: string;
}

/** Titre et accent de la carte d'un article, ou `{ article: false }` si le chemin n'en est pas un. */
export async function titreArticleDuChemin(segments: readonly string[]): Promise<TitreArticle> {
  const [rubrique, slug] = segments;
  if (segments.length !== 2 || !rubrique || !slug) return { article: false };
  const lecteur = LECTEURS[rubrique as RubriqueArticle];
  if (!lecteur || !(RUBRIQUES_ARTICLES as readonly string[]).includes(rubrique)) {
    return { article: false };
  }
  // R5 : éteint (défaut), la carte d'une actualité reste celle de sa rubrique, sans lecture en base.
  if (rubrique === "actualites" && process.env.OG_ARTICLE_CARTE_ENABLED !== "true") {
    return { article: false };
  }
  try {
    const brut = await lecteur(slug);
    const titre = brut ? titreDeCarteArticle(brut) : "";
    if (!titre) return { article: true };
    const accent = accentDeCarteArticle(titre);
    return { article: true, titre, ...(accent ? { accent } : {}) };
  } catch {
    return { article: true };
  }
}
