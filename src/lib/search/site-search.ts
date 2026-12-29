/**
 * Recherche site cross-content (2026-06-21) — étend la recherche `/recherche`
 * (V1 = KB seule) aux **articles** content-gen, aux **villes** pSEO et aux
 * **services/métiers**. Répond au besoin visiteur : chercher une ville, un mot,
 * un métier ou tout besoin et trouver le contenu pertinent partout sur le site.
 *
 * Sources agrégées :
 *   - KB      : `searchKnowledge` (FTS Postgres, `knowledge_*` public) — inchangé.
 *   - Articles: table `Article` publiés tier-1, mot par mot, sans accents ni casse, dans le
 *               titre, le résumé et le texte, classés par pertinence (RECH-1).
 *   - Villes  : `getIndexableVilles()` (villes avec copy), match nom accent/casse-
 *               insensible → page hub `/implantations/{region}/{ville}`.
 *   - Services: `SERVICES` (nom officiel / nav) → page hub du service.
 *
 * Tout est fail-open (try/catch sur la DB) : au build stub.invalid la partie DB
 * renvoie [], la partie statique (villes/services) reste fonctionnelle.
 */
import { getIndexableVillesCore } from "@/content/villes/core";
import { SERVICES } from "@/content/services";
import { searchKnowledge, type KbSearchHit } from "@/lib/knowledge/search-fts";
import { prisma } from "@/lib/prisma";
import type { Locale } from "@/i18n/routing";

/** Normalise pour un match casse + accents insensibles (« orleans » = « Orléans »). */
function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export interface SiteSearchVille {
  readonly nameFr: string;
  readonly region: string;
  readonly slug: string;
}
export interface SiteSearchService {
  readonly name: string;
  readonly href: string;
}
export interface SiteSearchArticle {
  readonly title: string;
  readonly slug: string;
}
export interface SiteSearchResults {
  readonly kb: readonly KbSearchHit[];
  readonly articles: readonly SiteSearchArticle[];
  readonly villes: readonly SiteSearchVille[];
  readonly services: readonly SiteSearchService[];
  readonly total: number;
}

function searchVilles(query: string, limit: number): SiteSearchVille[] {
  const nq = normalize(query);
  if (nq.length < 2) return [];
  return getIndexableVillesCore()
    .filter((v) => normalize(v.nameFr).includes(nq))
    .slice(0, limit)
    .map((v) => ({ nameFr: v.nameFr, region: v.region, slug: v.slug }));
}

function searchServices(query: string, locale: Locale, limit: number): SiteSearchService[] {
  const nq = normalize(query);
  if (nq.length < 2) return [];
  const isFr = locale === "fr";
  return SERVICES.filter((s) => {
    const official = normalize(isFr ? s.officialFr : s.officialEn);
    const navShort = normalize(isFr ? s.navShortFr : s.navShortEn);
    return official.includes(nq) || navShort.includes(nq);
  })
    .slice(0, limit)
    .map((s) => ({ name: isFr ? s.officialFr : s.officialEn, href: s.href }));
}

/** Mots vides français (sans accents) : ignorés dans la recherche d'articles. */
const MOTS_VIDES = new Set(
  (
    "au aux avec ce ces cet cette comment dans de des donc dont du elle elles en est et etre il ils " +
    "je la le les leur leurs ma mais mes mon ne ni nos notre nous on ou par pas plus pour qu que " +
    "quel quelle quelles quels qui quoi sa sans se ses si son sont sous sur ta te tes ton tu un " +
    "une vos votre vous"
  ).split(" "),
);
const NB_MOTS_MAX = 8;
const NB_CARACTERES_MAX = 100;

/** Variantes accentuées d'une lettre, pour chercher dans un texte sans `unaccent` (trop lent). */
const VARIANTES: Readonly<Record<string, string>> = {
  a: "[aàâäáãå]",
  c: "[cç]",
  e: "[eéèêë]",
  i: "[iîïíì]",
  n: "[nñ]",
  o: "[oôöóòõ]",
  u: "[uùûüú]",
  y: "[yÿý]",
  oe: "(o[eéèêë]|œ)",
  ae: "(a[eéèêë]|æ)",
};

/** Le même mot, qui trouve aussi ses formes accentuées et ses ligatures. */
function tolerantAuxAccents(mot: string): string {
  return mot.replace(/oe|ae|[aceinouy]/g, (l) => VARIANTES[l] ?? l);
}

interface Motif {
  /** Pour le titre et le résumé, déjà passés par `unaccent`. */
  readonly simple: string;
  /** Pour le texte de l'article, seulement passé en minuscules. */
  readonly texte: string;
}

/**
 * Découpe la requête (100 caractères au plus) en motifs d'expression régulière Postgres, un par mot
 * utile. Les mots ne contiennent que des lettres et des chiffres : aucun caractère n'y a de sens
 * spécial. Chaque mot se cherche à partir d'un début de mot.
 * Pluriel simple (« factures », « bureaux ») : quand le `s` ou le `x` final est retiré, le mot se
 * cherche entier, avec ou sans lui (« devis » ne trouve pas « devient »). « prix » n'est pas touché.
 * Un mot de 3 caractères ou moins (« ia », « pme ») se cherche entier lui aussi.
 */
function motifsDeRecherche(query: string): Motif[] {
  const mots = normalize(query.slice(0, NB_CARACTERES_MAX))
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((m) => m.length >= 2 && !MOTS_VIDES.has(m));
  const motifs = new Map<string, Motif>();
  for (const mot of mots) {
    const pluriel = mot.length >= 4 && /(s|aux|eux)$/.test(mot);
    const racine = pluriel ? mot.slice(0, -1) : mot;
    const fin = pluriel ? "[sx]?\\M" : racine.length <= 3 ? "s?\\M" : "";
    const simple = `\\m${racine}${fin}`;
    motifs.set(simple, { simple, texte: `\\m${tolerantAuxAccents(racine)}${fin}` });
  }
  return [...motifs.values()].slice(0, NB_MOTS_MAX);
}

/**
 * Articles publiés contenant au moins un des mots. Classement : meilleur champ touché (titre, puis
 * résumé, puis texte), puis nombre de mots trouvés, puis date. Le texte complet reste en base : seuls
 * le slug et le titre en sortent. `unaccent` est installée par la migration initiale.
 *
 * Deux passages : titre et résumé d'abord ; le texte, bien plus lourd à lire, n'est ouvert que si ce
 * premier passage rend moins de `limit` articles. Quand il suffit, le départage par nombre de mots
 * ignore le texte.
 */
async function searchArticles(
  query: string,
  locale: Locale,
  limit: number,
): Promise<SiteSearchArticle[]> {
  const motifs = motifsDeRecherche(query);
  if (motifs.length === 0) return [];
  const simples = motifs.map((m) => m.simple);
  const textes = motifs.map((m) => m.texte);
  // Requête paramétrée (gabarit étiqueté). `OFFSET 0` : chaque champ n'est préparé qu'une fois.
  const passage = (avecTexte: boolean) => prisma.$queryRaw<SiteSearchArticle[]>`
    SELECT c.title, c.slug
    FROM (
      SELECT a.id, a.published_at, t.title, t.slug,
        lower(unaccent(concat_ws(' ', t.title, t.meta_title))) AS titre,
        lower(unaccent(concat_ws(' ', t.excerpt, t.meta_description))) AS resume,
        CASE WHEN ${avecTexte}::boolean THEN lower(coalesce(t.body_text, '')) ELSE '' END AS texte
      FROM articles a
      JOIN article_translations t ON t.article_id = a.id AND t.locale = ${locale}::"Locale"
      WHERE a.status = 'published'
        AND a.indexation_tier = 'tier_1_indexable'
        AND a.is_news = false
      OFFSET 0
    ) c
    CROSS JOIN LATERAL (
      SELECT max(n.niveau) AS rang, count(*) FILTER (WHERE n.niveau > 0) AS mots
      FROM (
        SELECT CASE
            WHEN c.titre ~ m.motif THEN 3
            WHEN c.resume ~ m.motif THEN 2
            WHEN c.texte ~ m.motif_texte THEN 1
            ELSE 0
          END AS niveau
        FROM unnest(${simples}::text[], ${textes}::text[]) AS m(motif, motif_texte)
      ) n
    ) s
    WHERE s.rang > 0
    ORDER BY s.rang DESC, s.mots DESC, c.published_at DESC NULLS LAST, c.id
    LIMIT ${limit}
  `;
  try {
    let rows = await passage(false);
    if (rows.length < limit) rows = await passage(true);
    return rows.map((r) => ({ title: r.title, slug: r.slug }));
  } catch {
    return [];
  }
}

/**
 * Recherche cross-content. Lance les sources en parallèle, fail-open par source.
 * `total` = somme des résultats RÉELLEMENT affichés (pas le total FTS brut).
 */
export async function searchSite(params: {
  query: string;
  locale: Locale;
  limit?: number;
}): Promise<SiteSearchResults> {
  const { query, locale, limit = 20 } = params;
  const [kbRes, articles] = await Promise.all([
    // Fiches obsolètes exclues : leur page répond 404.
    searchKnowledge({ query, locale, limit, statuts: ["published"] }).catch(() => ({
      hits: [] as KbSearchHit[],
      total: 0,
    })),
    searchArticles(query, locale, 10),
  ]);
  const villes = searchVilles(query, 8);
  const services = searchServices(query, locale, 5);
  const total = kbRes.hits.length + articles.length + villes.length + services.length;
  return { kb: kbRes.hits, articles, villes, services, total };
}
