/**
 * Rendu des articles générés : un seul bloc « Sources », chapô de repli,
 * comptage de mots sur le texte. Fonctions pures, côté serveur uniquement
 * (aucun octet de JS navigateur).
 *
 * Contexte (audit B, 2026-11-26) : le pipeline pose en fin de corps une
 * `<section id="sources-axion"><h2>Sources</h2>…` (adresses brutes) ET la page
 * affiche le bloc « Sources & méthodologie » (`ArticleSources`, alimenté par les
 * citations en base). Résultat : deux H2 « Sources », dont un dans le sommaire.
 */

const SECTION_SOURCES_RE = /<section\b[^>]*\bid=["']sources-axion["'][^>]*>[\s\S]*?<\/section>/gi;
const ANCRE_RE = /(<a\b[^>]*>)([\s\S]*?)(<\/a>)/gi;
const HREF_RE = /\bhref=["']([^"']+)["']/i;
const ADRESSE_BRUTE_RE = /^(?:https?:\/\/|www\.)\S+$/i;

/**
 * Résidu de recherche : libellé d'une REQUÊTE (« Recherche RNCP "Intelligence artificielle" »,
 * « Résultats de recherche… ») pris pour le nom d'une source. Ce n'est pas un éditeur : on affiche
 * alors le nom de domaine de l'adresse exacte.
 */
export function estLibelleDeRecherche(titre: string): boolean {
  return /^\s*(?:\*+\s*)?(?:recherche|résultats?\s+de\s+recherche|requête|search(?:\s+results?)?)\b/iu.test(
    titre,
  );
}

/**
 * Adresse de source nettoyée : espaces, accent grave, apostrophe, guillemet, parenthèse, crochet,
 * point, virgule ou point-virgule collés en fin sont retirés ; http(s) seulement ; validée par
 * `new URL()`. Rend null si l'adresse n'est pas exploitable.
 */
export function nettoyerUrlSource(url: string | null | undefined): string | null {
  const brut = (url ?? "")
    .trim()
    .replace(/^[`'"(\[<]+/, "")
    .replace(/[`'")\].,;>\s]+$/u, "");
  if (!/^https?:\/\//i.test(brut)) return null;
  try {
    const u = new URL(brut);
    if (!u.hostname.includes(".")) return null;
    return brut;
  } catch {
    return null;
  }
}

/** Nom de domaine lisible (sans « www. ») ou null si l'adresse est illisible. */
export function nomDeDomaine(url: string): string | null {
  try {
    const hote = new URL(url.trim()).hostname.replace(/^www\./i, "");
    return hote.length > 0 ? hote : null;
  } catch {
    return null;
  }
}

/**
 * Titre de source lisible : marques Markdown retirées (`**`, `__`, `` ` ``, `*`
 * d'emphase) ; titre vide ou adresse brute → nom de domaine de `url`.
 */
export function titreSourceLisible(titre: string | null | undefined, url: string): string {
  const net = (titre ?? "")
    .replace(/\*{1,3}|_{2,3}|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (net && !ADRESSE_BRUTE_RE.test(net) && !estLibelleDeRecherche(net)) return net;
  return nomDeDomaine(url) ?? nomDeDomaine(net) ?? net;
}

/**
 * Garantit un seul bloc « Sources » à l'écran.
 *
 * - `aDesCitationsEnBase` : le bloc « Sources & méthodologie » les affiche déjà →
 *   on retire la section du corps (donc aussi son H2 du sommaire, à condition
 *   d'appeler ce helper AVANT `buildToc`).
 * - sinon on garde la section, mais le texte d'un lien qui est une adresse brute
 *   devient le nom de domaine (le `href` ne change pas).
 */
export function unSeulBlocSources(html: string, aDesCitationsEnBase: boolean): string {
  if (!html) return html;
  if (aDesCitationsEnBase) {
    return html.replace(SECTION_SOURCES_RE, "").trimEnd();
  }
  return html.replace(SECTION_SOURCES_RE, (section) =>
    section.replace(ANCRE_RE, (tout, ouvrante: string, texte: string, fermante: string) => {
      const texteNu = texte.replace(/<[^>]*>/g, "").trim();
      const href = HREF_RE.exec(ouvrante)?.[1] ?? texteNu;
      const lisible = titreSourceLisible(texteNu, href);
      if (!lisible || lisible === texteNu) return tout;
      return `${ouvrante}${lisible.replace(/&(?![a-z]+;|#\d+;)/gi, "&amp;")}${fermante}`;
    }),
  );
}

/**
 * Chapô : l'`excerpt` s'il est rempli, sinon la meta-description (jamais la
 * réponse directe, déjà affichée dans « Réponse rapide »). Chaîne vide si rien.
 */
export function chapoDeRepli(
  excerpt: string | null | undefined,
  metaDescription: string | null | undefined,
): string {
  const e = (excerpt ?? "").trim();
  if (e) return e;
  return (metaDescription ?? "").trim();
}

/**
 * Texte lisible du début d'un corps (repli de la « Réponse rapide » sans `directAnswer`) : un corps
 * HTML ne doit jamais faire afficher ses balises. Les titres, tableaux, figures et scripts sont
 * écartés (un H2 sans point final se collerait à la phrase suivante) ; un corps sans balise
 * est rendu tel quel.
 */
export function texteDuCorps(corps: string): string {
  if (!corps.includes("<")) return corps;
  return corps
    .replace(/<(script|style|h[1-6]|table|figure|nav|aside)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Nombre de mots du TEXTE d'un corps HTML (balises et entités ignorées). */
export function compterMotsTexte(html: string): number {
  const texte = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&[a-z]+;|&#\d+;/gi, "x")
    .trim();
  return texte ? texte.split(/\s+/).length : 0;
}
