/**
 * Données structurées des gabarits d'articles (PR M-J1, PLAN §8).
 *
 * Appelé par les gabarits v2 du blog, et aussi par les étapes marquées des guides (chargeur et
 * page `/guides`), hors de l'interrupteur BLOG_GABARITS_V2. Fonctions pures, serveur, sans
 * import (l'origine est lue sur l'URL de la page). Règles : chaque champ reprend un contenu
 * visible ; ni avis, ni note, ni prix, ni durée ; aucun `BreadcrumbList` (émis par
 * `<Breadcrumbs>`) ni second `FAQPage` ;
 * les `@id` existants sont conservés.
 */

type Noeud = Record<string, unknown>;

const TYPES_ARTICLE = new Set(["Article", "BlogPosting", "NewsArticle", "TechArticle"]);

export interface ContexteGraphe {
  readonly pageUrl: string;
  readonly locale: string;
  /** Titre visible de la page (h1). */
  readonly nom: string;
  /** Fil d'Ariane passé à `<Breadcrumbs>` : sa dernière entrée porte le `@id`. */
  readonly filAriane: ReadonlyArray<{ readonly href: string }>;
  /** Photo de l'article réellement affichée (chemin ou URL) ; absente avec la photo de repli. */
  readonly photoAffichee: string | null | undefined;
}

const origine = (url: string): string => /^https?:\/\/[^/]+/.exec(url)?.[0] ?? "";

/** Même fichier, une fois les deux adresses rendues absolues sur l'origine de la page. */
function memeImage(a: string, b: string, base: string): boolean {
  const absolue = (u: string) => (u.startsWith("/") && !u.startsWith("//") ? `${base}${u}` : u);
  return absolue(a) === absolue(b);
}

const type = (n: object): string => String((n as Noeud)["@type"] ?? "");

/** Nœud principal : l'article, ou à défaut le `HowTo` (page guide à chapitres). */
function principal(noeuds: ReadonlyArray<object>): Noeud | null {
  const trouve =
    noeuds.find((n) => TYPES_ARTICLE.has(type(n))) ?? noeuds.find((n) => type(n) === "HowTo");
  return (trouve as Noeud | undefined) ?? null;
}

function idPrincipal(n: Noeud, pageUrl: string): string {
  const ancre = type(n) === "HowTo" ? "howto" : "article";
  return typeof n["@id"] === "string" ? n["@id"] : `${pageUrl}#${ancre}`;
}

/** `@id` et `about` de la `FAQPage` ; `undefined` sans nœud principal. */
export function ancrageFaq(
  noeuds: ReadonlyArray<object>,
  pageUrl: string,
): { "@id": string; about: { "@id": string } } | undefined {
  const n = principal(noeuds);
  return n ? { "@id": `${pageUrl}#faq`, about: { "@id": idPrincipal(n, pageUrl) } } : undefined;
}

/** Ajoute des champs au nœud principal, sans rien changer aux autres. */
export function completerPrincipal(
  noeuds: ReadonlyArray<object>,
  champs: Readonly<Noeud>,
): ReadonlyArray<object> {
  const n = principal(noeuds);
  return n ? noeuds.map((x) => (x === n ? { ...n, ...champs } : x)) : noeuds;
}

/** Ajoute un nœud secondaire, seulement à côté d'un nœud principal. */
export function ajouterNoeud(
  noeuds: ReadonlyArray<object>,
  noeud: object | null,
): ReadonlyArray<object> {
  return noeud && principal(noeuds) ? [...noeuds, noeud] : noeuds;
}

/**
 * Relie le graphe : nœud `WebPage`, `mainEntityOfPage`, `@id` + `about` de la `FAQPage`.
 * Un `HowTo` perd `totalTime` / `estimatedCost` (la page v1 y mettait le temps de lecture).
 */
export function relierGraphe(
  noeuds: ReadonlyArray<object>,
  ctx: ContexteGraphe,
): ReadonlyArray<object> {
  const n = principal(noeuds);
  if (!n) return noeuds;
  const idPage = `${ctx.pageUrl}#webpage`;
  const faq = ancrageFaq(noeuds, ctx.pageUrl)!;
  const relies = noeuds.map((x) => {
    const sortie: Noeud = { ...(x as Noeud) };
    if (type(x) === "HowTo") {
      delete sortie["totalTime"];
      delete sortie["estimatedCost"];
    }
    if (x === n) {
      sortie["@id"] = idPrincipal(n, ctx.pageUrl);
      sortie["mainEntityOfPage"] = { "@id": idPage };
    }
    if (type(x) === "FAQPage") Object.assign(sortie, faq);
    return sortie;
  });
  const feuille = ctx.filAriane[ctx.filAriane.length - 1];
  // `primaryImageOfPage` seulement si l'image du nœud article est la photo affichée : sur une
  // actualité elle peut être l'image de partage (`ogImage`), que la page ne montre pas.
  const image = (n["image"] as { url?: unknown } | undefined)?.url;
  const page: Noeud = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": idPage,
    url: ctx.pageUrl,
    name: ctx.nom,
    inLanguage: ctx.locale === "fr" ? "fr-FR" : "en-US",
    isPartOf: { "@id": `${origine(ctx.pageUrl)}/#website` },
    ...(feuille
      ? {
          breadcrumb: {
            "@id": `${origine(ctx.pageUrl)}/${ctx.locale}${feuille.href}#breadcrumb`,
          },
        }
      : {}),
    ...(typeof image === "string" &&
    ctx.photoAffichee &&
    memeImage(image, ctx.photoAffichee, origine(ctx.pageUrl))
      ? { primaryImageOfPage: { "@type": "ImageObject", url: image } }
      : {}),
  };
  return [...relies, page];
}

const ENTITES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  rsquo: "’",
  laquo: "«",
  raquo: "»",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  agrave: "à",
  ugrave: "ù",
  ocirc: "ô",
  ccedil: "ç",
  hellip: "…",
};

/** Texte lisible d'un fragment HTML assaini : balises et scripts retirés, entités décodées. */
export function texteLisible(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<\/?(?:p|li|ul|ol|div|h\d|br|tr|td|th|table|aside|section|blockquote)\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, dec, hex, nom) => {
      if (dec) return String.fromCodePoint(Number(dec));
      if (hex) return String.fromCodePoint(parseInt(hex, 16));
      return ENTITES[String(nom).toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

export interface ElementListe {
  readonly nom: string;
  readonly ancre?: string | null | undefined;
}

/** `ItemList` d'éléments visibles, dans l'ordre affiché ; `null` sous deux éléments. */
export function listeVisible(params: {
  readonly pageUrl: string;
  readonly ancre: "comparatif" | "classement";
  readonly nom: string;
  readonly elements: ReadonlyArray<ElementListe>;
}): Noeud | null {
  const elements = params.elements.filter((e) => e.nom.length > 0);
  if (elements.length < 2) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${params.pageUrl}#${params.ancre}`,
    name: params.nom,
    numberOfItems: elements.length,
    itemListElement: elements.map((e, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: e.nom,
      ...(e.ancre ? { url: `${params.pageUrl}#${e.ancre}` } : {}),
    })),
  };
}

/** Les options numérotées d'une sélection : les `<h2 data-option>` du corps affiché. */
export function optionsAffichees(html: string): ElementListe[] {
  return [...html.matchAll(/<h2\b([^>]*\sdata-option=[^>]*)>([\s\S]*?)<\/h2>/gi)].map((m) => ({
    nom: texteLisible(m[2] ?? ""),
    ancre: /\sid\s*=\s*["']([^"']+)["']/i.exec(m[1] ?? "")?.[1],
  }));
}

/**
 * `HowTo` d'un guide : au moins deux étapes affichées, chacune avec un titre et un texte.
 * Ni durée, ni coût, ni outil : rien qui ne soit écrit sur la page.
 */
export function howToDesEtapes(params: {
  readonly pageUrl: string;
  readonly locale: string;
  readonly nom: string;
  readonly etapes: ReadonlyArray<{ readonly ancre: string; readonly titre: string }>;
  /** HTML visible de chaque étape, dans le même ordre. */
  readonly sections: ReadonlyArray<string>;
}): Noeud | null {
  const step = params.etapes.map((e, i) => ({
    "@type": "HowToStep",
    position: i + 1,
    name: texteLisible(e.titre),
    text: texteLisible(params.sections[i] ?? ""),
    url: `${params.pageUrl}#${e.ancre}`,
  }));
  if (step.length < 2 || step.some((s) => !s.name || !s.text)) return null;
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    "@id": `${params.pageUrl}#howto`,
    name: params.nom,
    url: params.pageUrl,
    inLanguage: params.locale === "fr" ? "fr-FR" : "en-US",
    step,
  };
}

/** `about` d'une définition : les termes du glossaire affichés en pastilles. */
export function termesDefinis(
  pageUrl: string,
  locale: string,
  termes: ReadonlyArray<{ readonly slug: string; readonly term: string }>,
): Noeud[] {
  return termes.map((t) => {
    const url = `${origine(pageUrl)}/${locale}/glossaire/${t.slug}`;
    return { "@type": "DefinedTerm", "@id": `${url}#term`, name: t.term, url };
  });
}

/** Ajoute à `isBasedOn` le jeu de données de l'Observatoire, sans retirer les sources citées. */
export function baserSurObservatoire(
  noeuds: ReadonlyArray<object>,
  pageUrl: string,
  locale: string,
): ReadonlyArray<object> {
  const n = principal(noeuds);
  if (!n) return noeuds;
  const existant = n["isBasedOn"];
  const releve = { "@id": `${origine(pageUrl)}/${locale}/observatoire-ia#dataset` };
  const isBasedOn = existant ? [existant, releve].flat() : releve;
  return completerPrincipal(noeuds, { isBasedOn });
}
