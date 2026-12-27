/**
 * Contrôle automatique après CHAQUE publication (V5-1). Types partagés par le planificateur
 * (site ET worker), l'analyse et le worker. Aucune donnée personnelle : des chemins publics seulement.
 */
export const TYPES_PUBLICATION = [
  "article",
  "actualite",
  "connaissance",
  "guide",
  "qr",
  "equipe",
  "video",
  "epingle",
  "image_banque",
] as const;
export type TypePublication = (typeof TYPES_PUBLICATION)[number];

/** Délai entre la publication (purge faite) et le contrôle. */
export const DELAI_CONTROLE_MS = 60_000;
export const NOM_FILE_CONTROLE_PUBLICATION = "controle-publication";
export const CLE_CONFIG_CONTROLE_PUBLICATION = "seo:controle-publication";

/**
 * Charge du job. NOUVELLE file : aucune forme de job existante n'est touchée (règle « DEUX conteneurs »).
 * Un worker qui ne connaît pas encore la file laisse simplement les jobs en attente.
 */
export interface ControlePublicationJobData {
  readonly type: TypePublication;
  /** URL absolue de la page publiée (hôte du site). */
  readonly url: string;
  /** `index` / `noindex` si l'appelant le sait ; sinon la règle « dans son plan ⇔ indexable » s'applique. */
  readonly robotsAttendu?: "index" | "noindex";
  readonly origine: string;
}

export const DEFAUTS_PUBLICATION = [
  "page_illisible",
  "statut_non_200",
  "robots_inattendu",
  "indexable_hors_plan",
  "noindex_dans_plan",
  "canonique_absente",
  "canonique_differente",
  "jsonld_illisible",
  "jsonld_absent",
  // N11 : fil d'Ariane (un seul, positions 1..n, dernier élément = canonique) et annonce d'emploi.
  "fil_absent",
  "fil_double",
  "fil_positions",
  "fil_dernier_faux",
  "annonce_balisee_a_tort",
  "annonce_absente",
] as const;
export type DefautPublication = (typeof DEFAUTS_PUBLICATION)[number];

/** Marqueur : « tous les plans de pages de `sitemap-index.xml` » (pages dont le plan dépend de la page). */
export const TOUS_LES_PLANS_DE_PAGES = "*";

/**
 * Plans où une page INDEXABLE de ce type doit figurer (chemins de l'hôte du site).
 * - `image_banque` : les fiches `/fr/galerie/<slug>` ne sont annoncées que par `sitemaps/images-fr.xml`
 *   (aucun plan de pages ne les porte) : ce plan fait foi, sinon chaque image publiée donnerait une fausse alerte.
 * - `epingle` : une épingle peut porter sur une page de ville, du blog ou des pages : tous les plans de pages.
 */
export const PLANS_PAR_TYPE: Readonly<Record<TypePublication, readonly string[]>> = {
  article: ["/sitemap-blog.xml", "/sitemap-news-evergreen.xml"],
  actualite: ["/sitemap-news.xml", "/sitemap-news-evergreen.xml", "/sitemap-blog.xml"],
  connaissance: ["/sitemap-knowledge.xml"],
  // Les guides individuels (`/guides/<slug>`) sont émis par le plan du blog (`resolveArticleRoute`).
  guide: ["/sitemap-blog.xml"],
  qr: ["/sitemap/faq.xml"],
  equipe: ["/sitemaps/equipe.xml"],
  video: ["/sitemap-videos.xml"],
  epingle: [TOUS_LES_PLANS_DE_PAGES],
  image_banque: ["/sitemaps/images-fr.xml"],
};

/**
 * Types dont le plan sort de la route de métadonnées en ISR (`src/app/sitemap.ts`, 86 400 s) : un paramètre de
 * requête ne contourne pas ce cache et la publication d'une Q/R ne le revalide pas.
 * Une nouvelle page y est absente jusqu'à 24 h : contrôler le plan à 60 s ferait une fausse alerte
 * `indexable_hors_plan`. Ces types ne sont donc pas contrôlés contre leur plan (page, robots, canonique, JSON-LD le sont).
 * Les fiches d'équipe n'en sont pas : `sitemaps/equipe.xml` est `force-dynamic`.
 */
export const PLANS_ISR: readonly TypePublication[] = ["qr"];

/** Plafond de plans lus pour le marqueur « tous les plans de pages ». */
export const PLANS_MAX_EPINGLE = 60;
