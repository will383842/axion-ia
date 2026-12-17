/**
 * Contrôle, en lecture seule, de la page réellement servie après publication.
 *
 * Logique pure (analyse du HTML, du sitemap) + un orchestrateur à dépendances injectées. Ne lit
 * que le site lui-même : tout autre hôte est refusé avant tout appel, les redirections ne sont
 * pas suivies. Ne dépublie rien, n'écrit rien : il rend une liste d'écarts, que l'appelant journalise
 * et signale.
 */

import { analyserBalisageServi } from "./controle-balisage-servi";

export type CodeEcart =
  | "hote-refuse"
  | "lecture-impossible"
  | "http-statut"
  | "http-statut-transitoire"
  | "canonique-absente"
  | "canonique-differente"
  | "image-multiple"
  | "image-absente"
  | "image-incoherente"
  | "jsonld-absent"
  | "jsonld-illisible"
  | "jsonld-article-absent"
  | "og-type-invalide"
  | "og-titre-absent"
  | "og-image-invalide"
  | "sitemap-illisible"
  | "sitemap-absent"
  | "titre-invalide"
  | "description-invalide"
  | "robots-invalide"
  | "h1-invalide"
  | "h2-invalide"
  | "jsonld-incomplet"
  | "partage-incomplet"
  | "image-tierce";

export interface Ecart {
  readonly code: CodeEcart;
  readonly detail: string;
}

const TYPES_ARTICLE = new Set(["BlogPosting", "NewsArticle", "Article"]);
const CHEMINS_CONTROLES = ["/fr/blog/", "/fr/actualites/"];
const SITEMAPS = ["/sitemap-blog.xml", "/sitemap-news.xml"];
const TAILLE_MAX = 3_000_000;

function racine(siteUrl: string): string | null {
  try {
    const u = new URL(siteUrl);
    return u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}

/** Vrai seulement pour une URL https de l'hôte exact du site, sans identifiants ni port. */
export function urlEstDuSite(url: string, siteUrl: string): boolean {
  const base = racine(siteUrl);
  if (!base) return false;
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      u.origin === base &&
      u.username === "" &&
      u.password === "" &&
      url.startsWith(`${base}/`)
    );
  } catch {
    return false;
  }
}

/** Seules les pages d'article (blog, actualités) sont contrôlées. */
export function estUrlControlable(url: string, siteUrl: string): boolean {
  if (!urlEstDuSite(url, siteUrl)) return false;
  const chemin = new URL(url).pathname;
  return CHEMINS_CONTROLES.some((p) => chemin.startsWith(p) && chemin.length > p.length);
}

function attributs(balise: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of balise.matchAll(/([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    out[m[1]!.toLowerCase()] = (m[3] ?? m[4] ?? "").replace(/&amp;/g, "&");
  }
  return out;
}

function balises(html: string, nom: string): Record<string, string>[] {
  return [...html.matchAll(new RegExp(`<${nom}\\b[^>]*>`, "gi"))].map((m) => attributs(m[0]));
}

function metas(html: string, cle: "property" | "name", valeur: string): string[] {
  return balises(html, "meta")
    .filter((a) => a[cle]?.toLowerCase() === valeur)
    .map((a) => (a["content"] ?? "").trim());
}

function estAbsolue(u: string): boolean {
  return /^https:\/\/[^/\s]+/i.test(u);
}

function blocsJsonLd(html: string): string[] {
  return [
    ...html.matchAll(
      /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
    ),
  ].map((m) => m[1]!);
}

function aplatir(noeud: unknown, sortie: Record<string, unknown>[]): void {
  if (Array.isArray(noeud)) return noeud.forEach((n) => aplatir(n, sortie));
  if (noeud && typeof noeud === "object") {
    const o = noeud as Record<string, unknown>;
    sortie.push(o);
    if (o["@graph"]) aplatir(o["@graph"], sortie);
  }
}

function urlsImage(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(urlsImage);
  if (v && typeof v === "object") {
    const u = (v as Record<string, unknown>)["url"];
    return typeof u === "string" ? [u] : [];
  }
  return [];
}

/** Égalité d'URL tolérante au seul « / » final : une différence de forme n'est pas un écart. */
function memeUrl(a: string, b: string): boolean {
  const norme = (u: string) => u.replace(/\/+$/, "");
  return norme(a) === norme(b);
}

/** Analyse le HTML servi pour `urlServie`. Liste vide = conforme. */
export function analyserPageServie(html: string, urlServie: string): Ecart[] {
  const ecarts: Ecart[] = [];
  const ajouter = (code: CodeEcart, detail: string) => ecarts.push({ code, detail });

  // 1. Balise canonique
  const canoniques = balises(html, "link")
    .filter((a) => (a["rel"] ?? "").toLowerCase().split(/\s+/).includes("canonical"))
    .map((a) => (a["href"] ?? "").trim());
  if (canoniques.length === 0) ajouter("canonique-absente", "aucune balise link rel=canonical");
  else if (canoniques.length > 1 || !memeUrl(canoniques[0]!, urlServie))
    ajouter("canonique-differente", `canonique « ${canoniques.join(" | ")} » ≠ ${urlServie}`);

  // 2. Open Graph et image d'en-tête unique
  const type = metas(html, "property", "og:type")[0];
  if (type !== "article") ajouter("og-type-invalide", `og:type = « ${type ?? "absent"} »`);
  if (!metas(html, "property", "og:title")[0])
    ajouter("og-titre-absent", "og:title absent ou vide");
  const images = metas(html, "property", "og:image").filter(Boolean);
  if (images.length === 0) ajouter("image-absente", "aucune og:image");
  else if (images.length > 1) ajouter("image-multiple", `${images.length} og:image`);
  if (images.length > 0 && !images.every(estAbsolue))
    ajouter("og-image-invalide", `og:image non absolue : ${images.join(" | ")}`);

  // 3. JSON-LD présent et lisible, avec un article
  const blocs = blocsJsonLd(html);
  if (blocs.length === 0) ajouter("jsonld-absent", "aucun script application/ld+json");
  else {
    const noeuds: Record<string, unknown>[] = [];
    let illisibles = 0;
    for (const b of blocs) {
      try {
        aplatir(JSON.parse(b), noeuds);
      } catch {
        illisibles += 1;
      }
    }
    if (illisibles > 0) ajouter("jsonld-illisible", `${illisibles} bloc(s) JSON-LD illisible(s)`);
    else {
      const article = noeuds.find((n) => {
        const t = n["@type"];
        return (Array.isArray(t) ? t : [t]).some(
          (x) => typeof x === "string" && TYPES_ARTICLE.has(x),
        );
      });
      if (!article) ajouter("jsonld-article-absent", "aucun BlogPosting / NewsArticle / Article");
      else if (images.length === 1) {
        const ld = urlsImage(article["image"]);
        if (ld.length > 0 && !ld.includes(images[0]!))
          ajouter("image-incoherente", `image JSON-LD ≠ og:image (${images[0]})`);
      }
    }
  }
  return ecarts;
}

/** Vrai si `<loc>` du sitemap contient exactement l'URL. */
export function presentDansSitemap(xml: string, url: string): boolean {
  return [...xml.matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/gi)].some(
    (m) => m[1]!.replace(/&amp;/g, "&") === url,
  );
}

export interface DepsControle {
  readonly siteUrl: string;
  readonly fetchFn?: typeof fetch;
  readonly attendre?: (ms: number) => Promise<void>;
  /** Délai avant la seconde lecture du sitemap (la page peut y entrer quelques minutes après). */
  readonly delaiSitemapMs?: number;
  /** Délai avant la nouvelle lecture d'une page non servie (publication encore en propagation). */
  readonly delaiReessaiMs?: number;
  /** Temps total maximal du contrôle d'une page, toutes requêtes et attentes comprises. */
  readonly budgetMs?: number;
}

/** Écarts qui disent « on n'a pas pu lire », pas « la page est fausse » : jamais d'alerte. */
const NON_CONCLUANTS: ReadonlySet<CodeEcart> = new Set<CodeEcart>([
  "lecture-impossible",
  "sitemap-illisible",
  "http-statut-transitoire",
]);

/** Vrai si l'écart est un défaut avéré de la page (donc à signaler), faux s'il est non concluant. */
export function estEcartAlertable(e: Ecart): boolean {
  return !NON_CONCLUANTS.has(e.code);
}

async function lire(
  url: string,
  siteUrl: string,
  fetchFn: typeof fetch,
  fin: number,
): Promise<{ status: number; corps: string }> {
  const reste = fin - Date.now();
  if (reste <= 0) throw new Error("budget de temps épuisé");
  if (!urlEstDuSite(url, siteUrl)) return { status: 0, corps: "" };
  const res = await fetchFn(url, {
    method: "GET",
    redirect: "manual",
    headers: {
      "user-agent": "AxionIA-ControlePageServie/1.0",
      accept: "text/html,application/xml",
    },
    signal: AbortSignal.timeout(Math.min(15_000, reste)),
  });
  if (res.status !== 200) return { status: res.status || 0, corps: "" };
  return { status: 200, corps: (await res.text()).slice(0, TAILLE_MAX) };
}

export async function controlerPageServie(
  url: string,
  deps: DepsControle,
): Promise<{ url: string; ecarts: Ecart[] }> {
  if (!urlEstDuSite(url, deps.siteUrl))
    return { url, ecarts: [{ code: "hote-refuse", detail: "URL hors du site" }] };
  const fetchFn = deps.fetchFn ?? fetch;
  const fin = Date.now() + (deps.budgetMs ?? 90_000);
  const attendre = deps.attendre ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const base = racine(deps.siteUrl)!;
  try {
    let page = await lire(url, deps.siteUrl, fetchFn, fin);
    if (page.status !== 200 && !(page.status >= 300 && page.status < 400)) {
      // La page vient d'être publiée : on relit une fois avant de conclure.
      await attendre(
        Math.min(deps.delaiReessaiMs ?? 20_000, Math.max(0, fin - Date.now() - 1_000)),
      );
      page = await lire(url, deps.siteUrl, fetchFn, fin);
    }
    if (page.status !== 200) {
      // Seuls 404/410 (et une redirection) sont des défauts avérés ; 5xx, 429, 0 : non concluant.
      const avere =
        page.status === 404 || page.status === 410 || (page.status >= 300 && page.status < 400);
      return {
        url,
        ecarts: [
          {
            code: avere ? "http-statut" : "http-statut-transitoire",
            detail: `statut ${page.status}`,
          },
        ],
      };
    }
    const ecarts = [...analyserPageServie(page.corps, url), ...analyserBalisageServi(page.corps)];

    const chercher = async (): Promise<boolean | null> => {
      let lu = false;
      for (const chemin of SITEMAPS) {
        let s: { status: number; corps: string };
        try {
          s = await lire(`${base}${chemin}`, deps.siteUrl, fetchFn, fin);
        } catch {
          continue; // sitemap illisible : non concluant, les écarts de la page sont gardés
        }
        if (s.status !== 200) continue;
        lu = true;
        if (presentDansSitemap(s.corps, url)) return true;
      }
      return lu ? false : null;
    };
    let present = await chercher();
    if (present === false) {
      await attendre(
        Math.min(deps.delaiSitemapMs ?? 45_000, Math.max(0, fin - Date.now() - 1_000)),
      );
      present = await chercher();
    }
    if (present === null) ecarts.push({ code: "sitemap-illisible", detail: "sitemaps non lus" });
    else if (!present) ecarts.push({ code: "sitemap-absent", detail: "URL absente des sitemaps" });
    return { url, ecarts };
  } catch (err) {
    return {
      url,
      ecarts: [
        {
          code: "lecture-impossible",
          detail: err instanceof Error ? err.message.slice(0, 120) : "erreur",
        },
      ],
    };
  }
}
